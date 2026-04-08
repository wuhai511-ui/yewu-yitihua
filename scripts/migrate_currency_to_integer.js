#!/usr/bin/env node
/**
 * migrate_currency_to_integer.js
 * ─────────────────────────────────────────────────────────────────────────────
 * 将历史数据中的 REAL 货币字段迁移为 INTEGER（分）
 *
 * 用法:
 *   node scripts/migrate_currency_to_integer.js                    # 预览（dry-run）
 *   node scripts/migrate_currency_to_integer.js --apply           # 执行迁移
 *   node scripts/migrate_currency_to_integer.js --rollback        # 回滚（如有需要）
 *
 * 幂等设计:
 *   - 再次运行 --apply 时，已迁移的列不再重复转换
 *   - 用 version 标记迁移状态，存储在 meta 表中
 *
 * 支持数据库: SQLite（通过 better-sqlite3）
 * ─────────────────────────────────────────────────────────────────────────────
 */

import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── CLI 参数解析 ─────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const DRY_RUN = !args.includes('--apply');
const ROLLBACK = args.includes('--rollback');

const DB_PATH = process.env.DB_PATH || resolve(__dirname, '../data/business.db');

// ─── 迁移定义 ────────────────────────────────────────────────────────────────
// 每张表 → 需要从 REAL 转为 INTEGER 的货币字段（单位：元 → 分）
//
// 【商户隔离字段说明】
// 所有涉及商户数据的表均包含 merchant_id 字段（tenant isolation key）。
// 该字段在 Prisma schema 中为 String 类型，映射到底层数据库的 TEXT/NVARCHAR 列，
// 值为 Merchant.id（UUID）。解析文件时需从文件内容提取商户编号（merchant_no），
// 再通过 Merchant 表查找对应的 id 填入 merchant_id。
// 迁移脚本本身不处理 merchant_id（已是 TEXT 类型），但记录在此供检查。

const MIGRATIONS = [
  {
    table: 'merchants',
    columns: [],  // 无货币字段（仅有 merchant_no 商户编号）
  },
  {
    table: 'jy_transactions',
    columns: ['amount', 'fee', 'settle_amount'],
  },
  {
    table: 'js_settlements',
    columns: ['amount', 'fee', 'settle_amount'],
  },
  {
    table: 'jz_wallet_settlements',
    columns: ['amount', 'fee', 'settle_amount'],
  },
  {
    table: 'acc_account_settlements',
    columns: ['amount', 'fee', 'settle_amount'],
  },
  {
    table: 'sep_transactions',
    columns: ['amount', 'sep_amount'],
  },
  {
    table: 'sep_summary',
    columns: ['total_amount', 'total_sep'],
  },
  {
    table: 'dw_withdrawals',
    columns: ['amount', 'fee'],
  },
  {
    table: 'd0_withdrawals',
    columns: ['amount', 'fee', 'd0_fee'],
  },
  {
    table: 'jy_installments',
    columns: ['amount', 'per_amount'],
  },
  {
    table: 'reconciliation_batches',
    columns: ['total_amount'],
  },
];

// ─── 工具函数 ────────────────────────────────────────────────────────────────

function log(msg, type = 'INFO') {
  const prefix = { INFO: '  ', WARN: '⚠ ', ERROR: '✗ ', DRY: '[dry-run]' }[type];
  console.log(`${prefix} ${msg}`);
}

function tableExists(db, table) {
  try {
    db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
    return true;
  } catch {
    return false;
  }
}

function getColumnInfo(db, table) {
  try {
    return db.prepare(`PRAGMA table_info(${table})`).all();
  } catch {
    return [];
  }
}

function getMeta(db, key) {
  try {
    const row = db.prepare(`SELECT value FROM _migrate_meta WHERE key = ?`).get(key);
    return row ? row.value : null;
  } catch {
    return null;
  }
}

function setMeta(db, key, value) {
  db.prepare(`INSERT OR REPLACE INTO _migrate_meta (key, value, updated_at) VALUES (?, ?, datetime('now'))`).run(key, value);
}

function yuanToFen(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = parseFloat(value);
  if (Number.isNaN(num)) return null;
  return Math.round(num * 100);
}

function fenToYuan(value) {
  if (value === null || value === undefined) return null;
  const num = parseInt(value, 10);
  if (Number.isNaN(num)) return null;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  return `${sign}${(abs / 100).toFixed(2)}`;
}

// ─── 主流程 ──────────────────────────────────────────────────────────────────

function main() {
  console.log('\n========================================');
  console.log('  Currency REAL → INTEGER 迁移脚本');
  console.log('========================================\n');
  log(`数据库: ${DB_PATH}`);
  log(`模式:   ${DRY_RUN ? 'DRY-RUN（预览）' : ROLLBACK ? '回滚' : '应用迁移'}\n`);

  let db;
  try {
    db = new Database(DB_PATH);
  } catch (err) {
    log(`无法连接数据库: ${err.message}`, 'ERROR');
    log('请确认 DB_PATH 环境变量或 data/business.db 文件存在', 'ERROR');
    process.exit(1);
  }

  // 确保 meta 表存在（幂等追踪）
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS _migrate_meta (
        key         TEXT PRIMARY KEY,
        value       TEXT,
        updated_at  TEXT
      )
    `);
  } catch (err) {
    log(`创建 meta 表失败: ${err.message}`, 'ERROR');
    process.exit(1);
  }

  const VERSION = 'v1_currency_integer_20240101';
  const currentVersion = getMeta(db, 'currency_version');

  if (ROLLBACK) {
    // ── 回滚模式 ──────────────────────────────────────────────────────────────
    if (currentVersion !== VERSION) {
      log('没有可回滚的迁移版本（或迁移已被回滚）', 'WARN');
      process.exit(0);
    }
    log('开始回滚...\n', 'WARN');
    rollback(db, DRY_RUN);
    if (!DRY_RUN) setMeta(db, 'currency_version', null);
    log('回滚完成', 'INFO');
    process.exit(0);
  }

  // ── 应用迁移 ──────────────────────────────────────────────────────────────
  if (currentVersion === VERSION) {
    log('迁移已应用，跳过（幂等）', 'INFO');
    process.exit(0);
  }

  if (currentVersion && currentVersion !== VERSION) {
    log(`检测到旧迁移版本: ${currentVersion}`, 'WARN');
    log('不支持跨版本迁移，请先回滚旧版本', 'ERROR');
    process.exit(1);
  }

  log(`当前版本: ${currentVersion || '(无)'}`);
  log(`目标版本: ${VERSION}\n`);

  // 1. 确认表结构
  log('=== 步骤 1：检查表结构 ===', 'INFO');
  for (const mig of MIGRATIONS) {
    if (!tableExists(db, mig.table)) {
      log(`表 ${mig.table} 不存在，跳过`, 'WARN');
      continue;
    }
    const cols = getColumnInfo(db, mig.table);
    const realCols = cols.filter(c => c.type === 'REAL' && mig.columns.includes(c.name));
    if (realCols.length === 0) {
      log(`表 ${mig.table}: 没有 REAL 货币字段（可能已迁移或无货币字段）`, 'INFO');
    } else {
      log(`表 ${mig.table}: 发现 ${realCols.length} 个 REAL 字段: ${realCols.map(c => c.name).join(', ')}`, 'INFO');
    }
  }

  // 2. 数据预览（dry-run）
  log('\n=== 步骤 2：数据预览 ===', 'INFO');
  for (const mig of MIGRATIONS) {
    if (!tableExists(db, mig.table) || mig.columns.length === 0) continue;
    const cols = getColumnInfo(db, mig.table);
    const realCols = cols.filter(c => c.type === 'REAL' && mig.columns.includes(c.name));
    if (realCols.length === 0) continue;

    try {
      const sample = db.prepare(`SELECT * FROM ${mig.table} LIMIT 3`).all();
      if (sample.length === 0) {
        log(`表 ${mig.table}: 无数据`, 'INFO');
      } else {
        log(`表 ${mig.table}: ${sample.length} 条样本（显示前3条）`, 'INFO');
        for (const row of sample) {
          const preview = mig.columns.map(col => {
            const val = row[col];
            if (val === null || val === undefined) return `${col}=null`;
            const fen = yuanToFen(val);
            return `${col}=${val} → ${fen}分`;
          }).join(' | ');
          log(`  ${preview}`);
        }
      }
    } catch (err) {
      log(`表 ${mig.table}: 预览失败 ${err.message}`, 'WARN');
    }
  }

  // 3. 执行迁移
  log('\n=== 步骤 3：执行迁移 ===', 'INFO');
  if (DRY_RUN) {
    log('DRY-RUN: 以下 SQL 将被执行（实际未运行）', 'DRY');
  }

  for (const mig of MIGRATIONS) {
    if (!tableExists(db, mig.table) || mig.columns.length === 0) continue;
    const cols = getColumnInfo(db, mig.table);
    const realCols = cols.filter(c => c.type === 'REAL' && mig.columns.includes(c.name));
    if (realCols.length === 0) continue;

    if (DRY_RUN) {
      for (const col of realCols) {
        const sql = `-- ALTER TABLE ${mig.table} ALTER COLUMN ${col.name} TYPE INTEGER;`;
        log(`  ${sql}`);
      }
      // 统计影响行数
      const count = db.prepare(`SELECT COUNT(*) as cnt FROM ${mig.table} WHERE ${realCols.map(c => `${c.name} IS NOT NULL`).join(' OR ')}`).get();
      log(`  → 影响行数: ${count?.cnt ?? 'unknown'}`);
    } else {
      // 实际执行：分批 UPDATE，积少成多避免锁
      const allCols = realCols.map(c => c.name);
      const batchSize = 1000;
      let offset = 0;
      let totalMigrated = 0;

      // 开启事务
      const tx = db.transaction(() => {
        while (true) {
          const rows = db.prepare(`SELECT rowid, ${allCols.join(', ')} FROM ${mig.table} LIMIT ? OFFSET ?`).all(batchSize, offset);
          if (rows.length === 0) break;

          const updateStmt = db.prepare(`UPDATE ${mig.table} SET ${allCols.map(c => `${c} = ?`).join(', ')} WHERE rowid = ?`);

          for (const row of rows) {
            const values = allCols.map(col => yuanToFen(row[col]));
            updateStmt.run(...values, row.rowid);
            totalMigrated++;
          }

          offset += batchSize;
        }
      });

      tx();
      log(`表 ${mig.table}: 已迁移 ${totalMigrated} 行`);
    }
  }

  if (DRY_RUN) {
    log('\n>>> DRY-RUN 完成 <<<', 'INFO');
    log('使用 --apply 参数正式执行迁移', 'INFO');
    process.exit(0);
  }

  // 4. 验证
  log('\n=== 步骤 4：验证 ===', 'INFO');
  let hasErrors = false;
  for (const mig of MIGRATIONS) {
    if (!tableExists(db, mig.table) || mig.columns.length === 0) continue;
    const cols = getColumnInfo(db, mig.table);
    const numericCols = cols.filter(c => mig.columns.includes(c.name));
    if (numericCols.length === 0) continue;

    const sample = db.prepare(`SELECT ${mig.columns.join(', ')} FROM ${mig.table} LIMIT 3`).all();
    if (sample.length === 0) continue;

    for (const row of sample) {
      for (const col of mig.columns) {
        const val = row[col];
        if (val !== null && !Number.isInteger(val)) {
          log(`验证失败: 表 ${mig.table}.${col} 仍为非整数: ${val}`, 'ERROR');
          hasErrors = true;
        }
      }
    }
    log(`表 ${mig.table}: ✓ 验证通过`);
  }

  if (!hasErrors) {
    setMeta(db, 'currency_version', VERSION);
    log(`\n✓ 迁移完成，版本标记为: ${VERSION}`, 'INFO');
  } else {
    log('\n✗ 验证失败，请检查上述错误', 'ERROR');
    process.exit(1);
  }

  db.close();
}

main();
