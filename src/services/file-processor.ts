/**
 * 文件处理统一入口
 * 支持 3 种来源：SFTP / Upload / API
 */
import type { Pool } from '../types/database.js';
import { JyParser } from '../parser/jy-parser.js';
import { JsParser } from '../parser/js-parser.js';
import { JzParser } from '../parser/jz-parser.js';
import { AccParser } from '../parser/acc-parser.js';
import { SepParser } from '../parser/sep-parser.js';
import { DwParser } from '../parser/dw-parser.js';
import { D0Parser } from '../parser/d0-parser.js';
import { JyFqParser } from '../parser/jy-fq-parser.js';
import { PrismaClient } from '@prisma/client';

export interface ProcessResult {
  success: boolean;
  records: number;
  type?: string;
  error?: string;
  fileId?: string;
}

type FileSource = 'sftp' | 'upload' | 'api';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const FILE_PARSERS: Record<string, any> = {
  JY: new JyParser(),
  JS: new JsParser(),
  JZ: new JzParser(),
  ACC: new AccParser(),
  SEP: new SepParser(),
  DW: new DwParser(),
  D0: new D0Parser(),
  JY_FQ: new JyFqParser(),
};

const PARSER_TAB = '\t';

export interface FileMeta {
  id: string;
  filename: string;
  type: string;
  source: string;
  records: number;
  createdAt: string;
}

interface ListFilesOptions {
  page: number;
  pageSize: number;
  fileType?: string;
}

export class FileProcessor {
  private prisma: PrismaClient | null = null;
  /** 内存中的文件元数据（key=fileId） */
  private files = new Map<string, FileMeta>();
  /** 内存中的文件记录（key=fileId） */
  private fileRecords = new Map<string, unknown[]>();

  constructor(private pool: Pool) {}

  setPrisma(prisma: PrismaClient): void {
    this.prisma = prisma;
  }

  /**
   * 统一处理入口
   * @param content  文件内容字符串
   * @param filename 文件名
   * @param source   来源 sftp | upload | api
   */
  async processBuffer(
    content: string,
    filename: string,
    source: FileSource
  ): Promise<ProcessResult> {
    if (!content || content.trim().length === 0) {
      return { success: false, records: 0, error: 'Empty file content' };
    }

    const fileType = guessFileType(filename);
    if (!fileType || fileType === 'PROOF' || fileType === 'SEP_SUM') {
      return {
        success: false,
        records: 0,
        error: `Unknown or unsupported file type: ${filename}`,
      };
    }

    const parser = FILE_PARSERS[fileType];
    if (!parser) {
      return { success: false, records: 0, error: `No parser for ${fileType}` };
    }

    const parseResult = parser.parse(content);
    if (!parseResult.success) {
      return { success: false, records: 0, error: parseResult.error };
    }

    // 写入数据库
    let savedCount = 0;
    if (this.prisma) {
      savedCount = await this.saveRecords(fileType, parseResult.records);
    } else {
      savedCount = parseResult.records.length;
    }

    const fileId = `${fileType}_${Date.now()}`;

    // 存储文件元数据
    this.files.set(fileId, {
      id: fileId,
      filename,
      type: fileType,
      source,
      records: savedCount,
      createdAt: new Date().toISOString(),
    });

    // 存储记录
    if (parseResult.records.length > 0) {
      this.fileRecords.set(fileId, parseResult.records);
    }

    return {
      success: true,
      records: savedCount,
      type: fileType,
      fileId,
    };
  }

  /**
   * processBuffer 的别名（兼容旧调用）
   */
  async processFile(content: string, filename: string, source: FileSource): Promise<ProcessResult> {
    return this.processBuffer(content, filename, source);
  }

  /**
   * 列出文件
   */
  listFiles(opts: ListFilesOptions): FileMeta[] {
    let files = Array.from(this.files.values());

    if (opts.fileType) {
      files = files.filter((f) => f.type === opts.fileType);
    }

    // 按创建时间倒序
    files.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const start = (opts.page - 1) * opts.pageSize;
    return files.slice(start, start + opts.pageSize);
  }

  /**
   * 获取文件详情
   */
  getFile(id: string): FileMeta | undefined {
    return this.files.get(id);
  }

  /**
   * 获取文件的解析记录
   * @returns null if file not found
   */
  getFileRecords(id: string, opts?: Partial<ListFilesOptions>): unknown[] | null {
    if (!this.files.has(id)) return null;
    const records = this.fileRecords.get(id) || [];
    if (!opts || (!opts.page && !opts.pageSize)) return records;
    const page = opts.page || 1;
    const pageSize = opts.pageSize || 20;
    const start = (page - 1) * pageSize;
    return records.slice(start, start + pageSize);
  }

  private async saveRecords(fileType: string, records: any[]): Promise<number> {
    if (!this.prisma) return records.length;

    const merchantNo = 'DEFAULT'; // TODO: 从文件路径或内容中提取商户号
    const merchant = await this.prisma.merchant.upsert({
      where: { merchant_no: merchantNo },
      update: {},
      create: { merchant_no: merchantNo, name: merchantNo, status: 1 },
    });

    switch (fileType) {
      case 'JY':
        return this.saveJyTransactions(merchant.id, records);
      case 'JS':
        return this.saveJsSettlements(merchant.id, records);
      case 'JZ':
        return this.saveJzSettlements(merchant.id, records);
      case 'ACC':
        return this.saveAccSettlements(merchant.id, records);
      case 'SEP':
        return this.saveSepTransactions(merchant.id, records);
      case 'DW':
        return this.saveDwWithdrawals(merchant.id, records);
      case 'D0':
        return this.saveD0Withdrawals(merchant.id, records);
      case 'JY_FQ':
        return this.saveJyInstallments(merchant.id, records);
      default:
        return records.length;
    }
  }

  private async saveJyTransactions(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      await this.prisma!.jyTransaction.upsert({
        where: {
          merchantId_merchant_order_no: {
            merchantId,
            merchant_order_no: r.merchant_order_no || r.merchantOrderNo || r.lakala_serial || `jy_${r.trans_date}_${r.lakala_serial}`,
          },
        },
        update: {
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
        },
        create: {
          merchantId,
          trans_date: r.trans_date || '',
          trans_time: r.trans_time || '',
          terminal_no: r.terminal_no || r.terminalNo || null,
          branch_name: r.branch_name || r.branchName || null,
          trans_type: r.trans_type || r.transType || null,
          lakala_serial: r.lakala_serial || r.lakalaSerial || '',
          orig_lakala_serial: r.orig_lakala_serial || r.origLakalaSerial || null,
          card_no: r.card_no || r.cardNo || null,
          pay_channel: r.pay_channel || r.payChannel || null,
          bank_name: r.bank_name || r.bankName || null,
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
          merchant_order_no: r.merchant_order_no || r.merchantOrderNo || null,
          pay_order_no: r.pay_order_no || r.payOrderNo || null,
          external_serial: r.external_serial || r.externalSerial || null,
          sys_ref_no: r.sys_ref_no || r.sysRefNo || null,
          remark: r.remark || null,
          pay_method: r.pay_method || r.payMethod || null,
        },
      });
    }
    return records.length;
  }

  private async saveJsSettlements(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      const serial = r.lakala_serial || r.lakalaSerial || '';
      const settleDate = r.settle_date || r.settleDate || '';
      await this.prisma!.jsSettlement.upsert({
        where: {
          merchantId_lakala_serial_settle_date: { merchantId, lakala_serial: serial, settle_date: settleDate },
        },
        update: {
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
          settle_status: Number(r.settle_status || r.settleStatus || 0),
        },
        create: {
          merchantId,
          trans_date: r.trans_date || r.transDate || '',
          trans_time: r.trans_time || r.transTime || null,
          terminal_no: r.terminal_no || r.terminalNo || null,
          lakala_serial: serial,
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
          settle_date: settleDate,
          settle_status: Number(r.settle_status || r.settleStatus || 0),
        },
      });
    }
    return records.length;
  }

  private async saveJzSettlements(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      const settleDate = r.settle_date || r.settleDate || '';
      const walletType = r.wallet_type || r.walletType || '';
      await this.prisma!.jzWalletSettlement.upsert({
        where: {
          merchantId_settle_date_wallet_type: { merchantId, settle_date: settleDate, wallet_type: walletType },
        },
        update: {
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
        },
        create: {
          merchantId,
          settle_date: settleDate,
          wallet_type: walletType,
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
        },
      });
    }
    return records.length;
  }

  private async saveAccSettlements(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      const accountNo = r.account_no || r.accountNo || '';
      const settleDate = r.settle_date || r.settleDate || '';
      await this.prisma!.accAccountSettlement.upsert({
        where: {
          merchantId_account_no_settle_date: { merchantId, account_no: accountNo, settle_date: settleDate },
        },
        update: {
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
        },
        create: {
          merchantId,
          account_no: accountNo,
          settle_date: settleDate,
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          settle_amount: BigInt(r.settle_amount || r.settleAmount || 0),
        },
      });
    }
    return records.length;
  }

  private async saveSepTransactions(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      const serial = r.lakala_serial || r.lakalaSerial || '';
      await this.prisma!.sepTransaction.upsert({
        where: {
          merchantId_lakala_serial: { merchantId, lakala_serial: serial },
        },
        update: {
          amount: BigInt(r.amount || 0),
          sep_amount: BigInt(r.sep_amount || r.sepAmount || 0),
          sep_rate: Number(r.sep_rate || r.sepRate || 0),
        },
        create: {
          merchantId,
          trans_date: r.trans_date || r.transDate || '',
          lakala_serial: serial,
          amount: BigInt(r.amount || 0),
          sep_amount: BigInt(r.sep_amount || r.sepAmount || 0),
          sep_rate: Number(r.sep_rate || r.sepRate || 0),
        },
      });
    }
    return records.length;
  }

  private async saveDwWithdrawals(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      const serial = r.withdraw_serial || r.withdrawSerial || r.lakala_serial || r.lakalaSerial || '';
      await this.prisma!.dwWithdrawal.upsert({
        where: {
          merchantId_withdraw_serial: { merchantId, withdraw_serial: serial },
        },
        update: {
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          status: Number(r.status || 0),
        },
        create: {
          merchantId,
          withdraw_date: r.withdraw_date || r.withdrawDate || '',
          withdraw_serial: serial,
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          status: Number(r.status || 0),
        },
      });
    }
    return records.length;
  }

  private async saveD0Withdrawals(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      const serial = r.lakala_serial || r.lakalaSerial || '';
      await this.prisma!.d0Withdrawal.upsert({
        where: {
          merchantId_lakala_serial: { merchantId, lakala_serial: serial },
        },
        update: {
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          d0_fee: BigInt(r.d0_fee || r.d0Fee || 0),
        },
        create: {
          merchantId,
          trans_date: r.trans_date || r.transDate || '',
          lakala_serial: serial,
          amount: BigInt(r.amount || 0),
          fee: BigInt(r.fee || 0),
          d0_fee: BigInt(r.d0_fee || r.d0Fee || 0),
        },
      });
    }
    return records.length;
  }

  private async saveJyInstallments(merchantId: string, records: any[]): Promise<number> {
    for (const r of records) {
      const serial = r.lakala_serial || r.lakalaSerial || '';
      await this.prisma!.jyInstallment.upsert({
        where: {
          merchantId_lakala_serial: { merchantId, lakala_serial: serial },
        },
        update: {
          amount: BigInt(r.amount || 0),
          installment_count: Number(r.installment_count || r.installmentCount || 0),
          per_amount: BigInt(r.per_amount || r.perAmount || 0),
        },
        create: {
          merchantId,
          trans_date: r.trans_date || r.transDate || '',
          lakala_serial: serial,
          amount: BigInt(r.amount || 0),
          installment_count: Number(r.installment_count || r.installmentCount || 0),
          per_amount: BigInt(r.per_amount || r.perAmount || 0),
        },
      });
    }
    return records.length;
  }
}

/** 从文件名判断文件类型 */
export function guessFileType(filename: string): string | null {
  const upper = filename.toUpperCase();
  if (upper.includes('JY_FQ') || upper.includes('JFQ')) return 'JY_FQ';
  if (upper.startsWith('JY_')) return 'JY';
  if (upper.startsWith('JS_')) return 'JS';
  if (upper.startsWith('JZ_')) return 'JZ';
  if (upper.startsWith('ACC_')) return 'ACC';
  if (upper.startsWith('SEP_SUM')) return 'SEP_SUM';
  if (upper.startsWith('SEP_')) return 'SEP';
  if (upper.startsWith('DW_')) return 'DW';
  if (upper.startsWith('D0_')) return 'D0';
  if (upper.endsWith('.PNG') || upper.endsWith('.JPG') || upper.endsWith('.JPEG')) return 'PROOF';
  return null;
}
