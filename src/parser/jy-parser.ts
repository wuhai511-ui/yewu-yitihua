import type { ParseResult, JyTransaction } from '../types/parser.js';

export class JyParser {
  // 字段映射：表头 -> 数据库字段
  private fieldMap: Record<string, string> = {
    '商户编号': 'merchant_no',
    '交易日期': 'trans_date',
    '交易时间': 'trans_time',
    '终端号': 'terminal_no',
    '分支机构': 'branch_name',
    '交易类型': 'trans_type',
    '拉卡拉流水号': 'lakala_serial',
    '原拉卡拉流水号': 'orig_lakala_serial',
    '卡号': 'card_no',
    '支付渠道': 'pay_channel',
    '银行名称': 'bank_name',
    '交易金额(分)': 'amount',
    '手续费(分)': 'fee',
    '结算金额(分)': 'settle_amount',
    '商户订单号': 'merchant_order_no',
    '支付订单号': 'pay_order_no',
    '外部流水号': 'external_serial',
    '系统参考号': 'sys_ref_no',
    '备注': 'remark',
    '支付方式': 'pay_method',
  };

  parse(content: string): ParseResult<JyTransaction> {
    if (!content || content.trim().length === 0) {
      return { success: false, records: [], error: 'Content is empty' };
    }

    const lines = content.trim().split('\n');
    if (lines.length === 0) {
      return { success: false, records: [], error: 'No lines to parse' };
    }

    // 解析表头
    const headers = this.parseLine(lines[0]);
    if (headers.length === 0) {
      return { success: false, records: [], error: 'Invalid header' };
    }

    // 解析数据行
    const records: JyTransaction[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      try {
        const values = this.parseLine(line);
        const record = this.mapToRecord(headers, values);
        if (record && this.validate(record)) {
          records.push(record);
        }
      } catch (error) {
        // 跳过无效行
        console.warn(`Line ${i + 1} parse error:`, error);
      }
    }

    return { success: true, records };
  }

  validate(record: Partial<JyTransaction>): boolean {
    const required = ['merchant_no', 'trans_date', 'lakala_serial', 'amount', 'fee', 'settle_amount'];
    return required.every(field => record[field as keyof JyTransaction] !== undefined && record[field as keyof JyTransaction] !== '');
  }

  private parseLine(line: string): string[] {
    return line.split('|').map(field => field.trim());
  }

  private mapToRecord(headers: string[], values: string[]): JyTransaction | null {
    const raw: Record<string, unknown> = {};

    headers.forEach((header, index) => {
      const fieldName = this.fieldMap[header];
      if (fieldName && values[index] !== undefined) {
        raw[fieldName] = values[index];
      }
    });

    return {
      merchant_no: String(raw.merchant_no || ''),
      trans_date: String(raw.trans_date || ''),
      trans_time: String(raw.trans_time || ''),
      terminal_no: raw.terminal_no ? String(raw.terminal_no) : undefined,
      branch_name: raw.branch_name ? String(raw.branch_name) : undefined,
      trans_type: raw.trans_type ? String(raw.trans_type) : undefined,
      lakala_serial: String(raw.lakala_serial || ''),
      orig_lakala_serial: raw.orig_lakala_serial ? String(raw.orig_lakala_serial) : undefined,
      card_no: raw.card_no ? String(raw.card_no) : undefined,
      pay_channel: raw.pay_channel ? String(raw.pay_channel) : undefined,
      bank_name: raw.bank_name ? String(raw.bank_name) : undefined,
      amount: parseInt(String(raw.amount || '0'), 10) || 0,
      fee: parseInt(String(raw.fee || '0'), 10) || 0,
      settle_amount: parseInt(String(raw.settle_amount || '0'), 10) || 0,
      merchant_order_no: raw.merchant_order_no ? String(raw.merchant_order_no) : undefined,
      pay_order_no: raw.pay_order_no ? String(raw.pay_order_no) : undefined,
      external_serial: raw.external_serial ? String(raw.external_serial) : undefined,
      sys_ref_no: raw.sys_ref_no ? String(raw.sys_ref_no) : undefined,
      remark: raw.remark ? String(raw.remark) : undefined,
      pay_method: raw.pay_method ? String(raw.pay_method) : undefined,
    };
  }
}
