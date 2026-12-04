// Tests every database script in a local Postgres (no Supabase project needed).
// npm install @electric-sql/pglite && node test.mjs .
import {PGlite} from '@electric-sql/pglite';import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';import fs from 'fs';import assert from 'assert';
const D=process.argv[2];const db=new PGlite({extensions:{pgcrypto}});
// minimal Supabase stand-in
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema extensions;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('t.uid',true),'')::uuid$$;
create function auth.email() returns text language sql stable as $$select email from auth.users where id=auth.uid()$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',auth.email())$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql immutable as $$select (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1]$$;
grant usage on schema auth,storage,extensions to authenticated,anon,service_role;grant all on storage.objects to authenticated;grant execute on all functions in schema auth to authenticated;grant select on auth.users to authenticated;
alter default privileges revoke execute on functions from public;`);
const run=async f=>{try{await db.exec(fs.readFileSync(D+'/'+f,'utf8'))}catch(e){console.log('FAIL',f,e.message);process.exit(1)}};
for(const f of ['schema.sql','02_documents.sql','03_pilot.sql','04_trade.sql','05_file_deletion.sql'])await run(f);
const U={b:'00000000-0000-0000-0000-00000000000b',s:'00000000-0000-0000-0000-00000000000c',a:'00000000-0000-0000-0000-00000000000a'};
for(const k in U)await db.query('insert into auth.users values($1,$2)',[U[k],k+'@x.com']);
const as=async(u,q,p=[])=>{await db.exec(`reset role;set t.uid='${u?U[u]:''}';set role authenticated`);try{return (await db.query(q,p)).rows}finally{await db.exec('reset role')}};
const bad=async(u,q,p)=>{try{await as(u,q,p)}catch(e){return e.message}throw new Error('should fail: '+q)};
const own=async(q,p=[])=>{await db.exec('reset role');return (await db.query(q,p)).rows};
for(const [k,n,t] of [['b','Alici','manufacturer'],['s','Satici','supplier'],['a','SolChain','manufacturer']])await as(k,'select create_company_and_profile($1,$2,$3)',[n,t,'Ad Soyad']);
await own('insert into platform_admins values($1)',[U.a]);
const C=Object.fromEntries((await own('select p.id u,p.company_id c from profiles p')).map(x=>[x.u,x.c]));
const L=(await as('b',"select invite_supplier('s@x.com') i"))[0].i;await as('s','select accept_invite($1)',[L]);
const mk=async no=>(await as('b',"select create_trade_order($1,$2,'Panel',10,'ton',5,current_date+5,'not|lu') i",[C[U.s],no]))[0].i;
const step=(u,o,k,q=null)=>as(u,'select trade_step($1,$2,$3,null,null)',[o,k,q]);
// an order made before part 6 (old hashes), then the migration
const o1=await mk('P1');await step('s',o1,'confirmed');
await run('06_proof_privacy.sql');await run('06_proof_privacy.sql'); // also safe to run twice
await step('s',o1,'shipped');await step('b',o1,'received',9.5);await step('b',o1,'accepted');
let r=await as('b','select * from trade_check($1)',[o1]);assert.equal(r.length,5);assert(r.every(x=>x.ok),JSON.stringify(r));
assert((await as('s','select * from trade_check($1)',[o1])).every(x=>x.ok));
await db.exec("set timezone='Asia/Tokyo';set datestyle='German'");assert((await as('b','select * from trade_check($1)',[o1])).every(x=>x.ok),'locale');
// tampering
const ids=r.map(x=>x.id);await own('update trade_events set qty=10 where id=$1',[ids[3]]);
r=await as('b','select * from trade_check($1)',[o1]);assert.deepEqual(r.map(x=>x.ok),[true,true,true,false,true]);await own('update trade_events set qty=9.5 where id=$1',[ids[3]]);
const o2=await mk('P2');await step('s',o2,'confirmed');await step('s',o2,'shipped');const e2=await own('select id from trade_events where order_id=$1 order by id',[o2]);await own('delete from trade_events where id=$1',[e2[1].id]);
assert.deepEqual((await as('b','select * from trade_check($1)',[o2])).map(x=>x.ok),[true,false]);
// admin sees no orders, no events, cannot check
assert.equal((await as('a','select * from trade_orders')).length,0);assert.equal((await as('a','select * from trade_events')).length,0);assert.match(await bad('a','select * from trade_check($1)',[o1]),/not your order/);
assert.equal((await as('b','select * from trade_orders')).length,2);assert((await as('s','select * from trade_events')).length>0);
assert.match(await bad('b',"select trade_log($1,'accepted',1,null,null)",[o1]),/permission denied/);assert.match(await bad('b','update trade_events set qty=1'),/permission denied/);
// files: admin must log first
const path=C[U.s]+'/x.pdf';await own("insert into storage.objects(bucket_id,name) values('documents',$1)",[path]);
const doc=(await as('s',"insert into documents(company_id,doc_type,issuer,file_path) values($1,'other','SGK',$2) returning id",[C[U.s],path]))[0].id;
const see=u=>as(u,'select name from storage.objects');
assert.equal((await see('s')).length,1);assert.equal((await see('b')).length,0);assert.equal((await see('a')).length,0);
assert.match(await bad('b',"select log_document_access($1,'open')",[doc]),/only platform admins/);
await as('a',"select log_document_access($1,'open')",[doc]);assert.equal((await see('a')).length,1);
assert.equal((await as('s','select * from document_access_log')).length,1);assert.equal((await as('b','select * from document_access_log')).length,0);
await own("update document_access_log set created_at=now()-interval '11 minutes'");assert.equal((await see('a')).length,0);
// decision and deletion
await as('a',"select log_document_access($1,'delete')",[doc]);assert.equal((await as('a','delete from storage.objects returning name')).length,0,'not before decision');
await as('a',"select verify_document($1,'verified','edevlet_barcode',null)",[doc]);assert.match(await bad('a','select document_file_deleted($1)',[doc]),/still exists/);
assert.equal((await as('a','delete from storage.objects returning name')).length,1);await as('a','select document_file_deleted($1)',[doc]);
assert.equal((await own('select file_path from documents where id=$1',[doc]))[0].file_path,null);
// the server function's role
await db.exec('set role service_role');await db.query('select id,kind,record_hash from trade_events');await db.query("update trade_events set tx_signature='x',network='devnet' where id=$1",[ids[0]]);let m='';try{await db.query('update trade_events set qty=1')}catch(e){m=e.message}assert.match(m,/permission denied/);await db.exec('reset role');
// part 7: employees, roles, notifications
await run('07_team_notifications.sql');await run('07_team_notifications.sql');
U.w='00000000-0000-0000-0000-00000000000d';U.q='00000000-0000-0000-0000-00000000000e';for(const k of ['w','q'])await db.query('insert into auth.users values($1,$2)',[U[k],k+'@x.com']);
assert((await own('select notified_at from trade_events')).every(x=>x.notified_at));
assert.match(await bad('b',"update profiles set role='quality'"),/permission denied/);
await as('b',"select invite_member(' W@x.com ','warehouse')");await as('b',"select invite_member('q@x.com','warehouse')");await as('b',"select invite_member('q@x.com','quality')");
assert.deepEqual(await as('w','select * from pending_member_invite()'),[{company:'Alici',role:'warehouse'}]);assert.equal((await as('s','select * from pending_member_invite()')).length,0);
assert.equal((await as('b','select * from member_invites')).length,2);assert.equal((await as('s','select * from member_invites')).length,0);
for(const k of ['w','q'])await as(k,"select accept_member_invite('Yeni Kisi')");assert.match(await bad('w',"select accept_member_invite('X')"),/already belong/);
assert.match(await bad('w',"select invite_member('z@x.com','admin')"),/only company admins/);assert.match(await bad('w','select set_member($1,null)',[U.b]),/only company admins/);
assert.equal((await as('w',"update companies set sector='metal' returning id")).length,0);assert.equal((await as('b',"update companies set sector='metal' returning id")).length,1);
assert.match(await bad('b',"update companies set kind='supplier'"),/permission denied/);
const o3=await mk('P3');assert.match(await bad('w',"select trade_step($1,'cancelled',null,null,null)",[o3]),/your role/);
await step('s',o3,'confirmed');await step('s',o3,'shipped');assert.match(await bad('q',"select trade_step($1,'received',5,null,null)",[o3]),/your role/);
await step('w',o3,'received',10);assert.match(await bad('w',"select trade_step($1,'accepted',null,null,null)",[o3]),/your role/);await step('q',o3,'accepted');
assert((await as('w','select * from trade_check($1)',[o3])).every(x=>x.ok));
assert.match(await bad('w',"select invite_supplier('n@x.com')"),/your role/);
assert.match(await bad('s','select set_member($1,null)',[U.w]),/not found/);assert.match(await bad('b','select set_member($1,null)',[U.b]),/yourself/);
await as('b',"select set_member($1,'quality')",[U.w]);await as('b','select set_member($1,null)',[U.w]);assert.equal((await as('w','select * from trade_orders')).length,0);
await db.exec('set role service_role');assert.equal((await db.query('select id from trade_events where notified_at is null')).rows.length,5);await db.query('update trade_events set notified_at=now()');await db.query('select o.order_no,c.name,p.role from trade_orders o,companies c,profiles p');await db.exec('reset role');
// part 8: payments and the manufacturer's scorecard
await run('08_buyer_card.sql');await run('08_buyer_card.sql');
const card=async(u='s')=>(await as(u,'select * from buyer_scorecard($1)',[C[U.b]]))[0];
const pay=(u,o,k,d)=>as(u,'select trade_step($1,$2,null,current_date-$3::int,null)',[o,k,d]);
assert.equal((await card()).payments,0,'old orders have no payment term');assert.match(await bad('s',"select trade_step($1,'paid')",[o3]),/not allowed/);
// delivered `recv` days ago, 30 days to pay
const mkp=async(no,recv)=>{const o=(await as('b',"select create_trade_order($1,$2,'Panel',10,'ton',5,current_date+5,null,30) i",[C[U.s],no]))[0].i;await step('s',o,'confirmed');await step('s',o,'shipped');await as('b',"select trade_step($1,'received',10,current_date-$2::int,null)",[o,recv]);return o};
const p1=await mkp('Y1',40),p2=await mkp('Y2',50),p3=await mkp('Y3',35),p4=await mkp('Y4',5);
let k=await card();assert.deepEqual([k.payments,k.on_time,k.overdue,k.enough_data],[3,0,3,true]);
await pay('s',p1,'paid',12);await pay('s',p2,'paid',10);await pay('s',p4,'paid',1); // on time, 10 days late, early
k=await card();assert.deepEqual([k.payments,k.on_time,+k.on_time_pct,k.overdue,+k.avg_late_days],[4,2,50,1,3.8]);
assert.match(await bad('s',"select trade_step($1,'paid')",[p1]),/not allowed/);assert.match(await bad('b',"select trade_step($1,'paid')",[p3]),/not allowed/);
assert.match(await bad('s',"select trade_step($1,'pay_disputed')",[p1]),/not allowed/);
await pay('b',p3,'pay_disputed',0);await pay('b',p2,'pay_disputed',0);k=await card();assert.deepEqual([k.payments,k.on_time,k.overdue,k.pay_disputed],[2,2,0,2]);assert.equal(k.enough_data,false);
assert.match(await bad('b',"select trade_step($1,'pay_disputed')",[p2]),/not allowed/);
await pay('s',p2,'paid',21);k=await card();assert.deepEqual([k.payments,k.on_time,k.pay_disputed],[3,3,1]);assert.deepEqual(await card('b'),k);
const p5=await mkp('Y5',2);assert.match(await bad('b',"select trade_step($1,'pay_disputed')",[p5]),/not allowed/);
assert.equal((await as('s','select status from trade_orders where id=$1',[p1]))[0].status,'received');assert((await as('s','select * from trade_check($1)',[p2])).every(x=>x.ok));
assert.match(await bad('q',"select trade_step($1,'pay_disputed')",[p1]),/your role/);
// documents, and who may look
assert.deepEqual([k.docs_required,k.docs_ok],[3,0]);
await own("insert into documents(company_id,doc_type,issuer,requirement_code,status,issued_on) values($1,'tax_certificate','GIB','base_tax','verified',current_date),($1,'sgk_no_debt','SGK','base_sgk','verified',current_date-31)",[C[U.b]]);assert.equal((await card()).docs_ok,1);
U.n='00000000-0000-0000-0000-00000000000f';await db.query("insert into auth.users values($1,'n@x.com')",[U.n]);await as('n',"select create_company_and_profile('Yeni','supplier','Ad')");
for(const u of ['n','a'])assert.match(await bad(u,'select * from buyer_scorecard($1)',[C[U.b]]),/not allowed/);
await as('b',"select invite_supplier('n@x.com')");assert.equal((await card('n')).docs_ok,1,'an invited supplier can look first');
console.log('ALL SQL TESTS PASSED');
