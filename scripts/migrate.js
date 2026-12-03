// db/schema.sql을 Neon에 적용한다: npm run db:migrate (.env의 DATABASE_URL 사용)
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL 없음: .env.example 참고');
const sql = neon(process.env.DATABASE_URL);
const text = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
// shortcut: ';' 기준 분리, 스키마에 함수/트리거가 생기면 다른 방식 필요
for (const stmt of text.split(';').map(s => s.trim()).filter(Boolean)) await sql.query(stmt);
const tables = await sql`select table_name from information_schema.tables where table_schema='public' order by 1`;
console.log('ok:', tables.map(t => t.table_name).join(', '));
