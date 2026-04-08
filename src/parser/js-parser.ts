import type { ParseResult, JsSettlement } from '../types/parser.js';
import { BaseParser } from './base-parser.js';

export class JsParser extends BaseParser<JsSettlement> {
  protected fieldMap: Record<string, string> = {
    '商户编号': 'merchant_no',
    '交易日期': 'trans_date',
    '交易时间': 'trans_time',
    '终端号': 'terminal_no',
    '拉卡拉流水号': 'lakala_serial',
    '交易金额(分)': 'amount',
    '手续费(分)': 'fee',
    '结算金额(分)': 'settle_amount',
    '结算日期': 'settle_date',
    '结算状态': 'settle_status',
  };

  parse(content: string): ParseResult<JsSettlement> {
    if (!content || content.trim().length === 0) {
      return { success: false, records: [], error: 'Content is empty' };
    }

    const lines = content.trim().split('\n');
    if (lines.length === 0) {
      return { success: false, records: [], error: 'No lines to parse' };
    }

    const headers = this.parseLine(lines[0]);
    if (headers.length === 0) {
      return { success: false, records: [], error: 'Invalid header' };
    }

    const records: JsSettlement[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      try {
        const values = this.parseLine(line);
        const rawRecord = this.mapToRecord(headers, values);
        const record = this.convertRecord(rawRecord);
        if (record && this.validate(record)) {
          records.push(record);
        }
      } catch (error) {
        console.warn(`Line ${i + 1} parse error:`, error);
      }
    }

    return { success: true, records };
  }

  validate(record: Partial<JsSettlement>): boolean {
    const required = ['merchant_no', 'trans_date', 'lakala_serial', 'amount', 'fee', 'settle_amount', 'settle_date', 'settle_status'];
    return required.every(field => record[field as keyof JsSettlement] !== undefined && record[field as keyof JsSettlement] !== '');
  }

  private convertRecord(raw: Record<string, unknown>): JsSettlement | null {
    return {
      merchant_no: String(raw.merchant_no || ''),
      trans_date: String(raw.trans_date || ''),
      trans_time: String(raw.trans_time || ''),
      terminal_no: raw.terminal_no ? String(raw.terminal_no) : undefined,
      lakala_serial: String(raw.lakala_serial || ''),
      amount: this.parseNumber(String(raw.amount || '0')),
      fee: this.parseNumber(String(raw.fee || '0')),
      settle_amount: this.parseNumber(String(raw.settle_amount || '0')),
      settle_date: String(raw.settle_date || ''),
      settle_status: this.parseNumber(String(raw.settle_status || '0')),
    };
  }
}
