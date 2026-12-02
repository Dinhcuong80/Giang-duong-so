'use strict';
/* Chế độ đám mây (Supabase): đăng nhập, phân quyền, đồng bộ, tải tài liệu. Không cấu hình = chạy cục bộ như cũ. */
const CFG=window.NHCH_CONFIG||{};
const CLOUD=!!(CFG.supabaseUrl&&CFG.supabaseKey&&window.supabase);
const ROLES={admin:'Quản trị',giangvien:'Giảng viên biên soạn',truongbm:'Trưởng bộ môn / thẩm định'};
const STATUSES=['Đang biên soạn','Chờ thẩm định','Cần chỉnh sửa','Đã thẩm định','Đã nghiệm thu'];
const DOCKINDS=['Đề cương chi tiết học phần','Giáo trình / tài liệu học tập','Ma trận / đặc tả','Văn bản quy định','Khác'];
let sb=null,me=null,meta={},cloudUsers=[],members=[],docs={};
let timer=null,syncing=false;
const STYLE=document.createElement('style');
STYLE.textContent='#auth{position:fixed;inset:0;background:linear-gradient(135deg,#1b2a5e,#2f4590);display:flex;align-items:center;justify-content:center;z-index:50;padding:16px}#auth .box{background:#fff;border-radius:14px;padding:26px;width:100%;max-width:400px;box-shadow:0 20px 50px rgba(0,0,0,.3)}#auth h2{margin:0 0 4px;color:#1b2a5e}#auth input{margin:4px 0 10px}#auth .sw{display:flex;gap:6px;margin:12px 0}#auth .sw button{flex:1}.userbox{background:#f4f7ff;border:1px solid #d9e1f5;border-radius:10px;padding:10px;margin-bottom:10px;font-size:13px}.userbox b{display:block;color:#1b2a5e}#syncst{font-size:12px;margin:6px 0;color:#64748b}.statusbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fffbea;border:1px solid #f1dc8a;border-radius:10px;padding:8px 12px;margin-bottom:14px}.statusbar .grow{flex:1}.cklist{display:flex;flex-wrap:wrap;gap:4px 14px}.cklist input{width:auto;margin:0}.cklist label{font-weight:400;font-size:13px;display:inline-flex;gap:4px;align-items:center}';
document.head.appendChild(STYLE);
const role=()=>me&&me.approved?me.role:null;
const isAdmin=()=>role()==='admin';
function canEdit(c){
  if(!CLOUD)return true;if(!c)return false;const r=role(),st=c.status||'Đang biên soạn';
  if(r==='admin')return true;if(r==='truongbm')return st!=='Đã nghiệm thu';
  if(r==='giangvien')return st==='Đang biên soạn'||st==='Cần chỉnh sửa';return false;
}
const setSync=(t,bad)=>{const e=document.getElementById('syncst');if(e){e.textContent=t;e.style.color=bad?'#b91c1c':'#64748b'}ui.sync=[t,bad]};
const clk=()=>new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});
/* ---------- đồng bộ ---------- */
const rowOf=c=>{const d=JSON.parse(JSON.stringify(c));delete d.status;delete d.created_by;return{ten:c.ten||'',ma:c.ma||'',data:d}};
function fromRow(r){const c=r.data||{};c.id=r.id;c.status=r.status;c.created_by=r.created_by;meta[r.id]={at:r.updated_at,saved:JSON.stringify(rowOf(c)),isNew:false};return c}
async function fetchAll(){
  const {data,error}=await sb.from('courses').select('*').order('ten');if(error)throw error;
  db.courses=data.map(fromRow);if(!db.courses.some(c=>c.id===db.sel))db.sel=db.courses[0]?db.courses[0].id:null;
}
function scheduleSync(){if(!CLOUD)return;clearTimeout(timer);setSync('Đang chờ lưu…');timer=setTimeout(syncNow,900)}
async function syncNow(){
  if(syncing){timer=setTimeout(syncNow,600);return}syncing=true;let err=null,n=0;
  for(const c of db.courses){
    const m=meta[c.id]||(meta[c.id]={at:null,saved:'',isNew:true});const row=rowOf(c),js=JSON.stringify(row);
    if(js===m.saved&&!m.isNew&&!m.statusDirty)continue;
    if(!m.isNew&&!canEdit(c)&&!m.statusDirty)continue;
    try{
      if(m.isNew){const {data,error}=await sb.from('courses').insert(Object.assign({id:c.id,status:c.status||'Đang biên soạn'},row)).select().single();if(error)throw error;m.at=data.updated_at;m.isNew=false}
      else{const {data,error}=await sb.from('courses').update(Object.assign({status:c.status},row)).eq('id',c.id).eq('updated_at',m.at).select();if(error)throw error;
        if(!data.length){err='Học phần “'+(c.ten||c.ma)+'” vừa được người khác cập nhật. Bấm “Tải lại” để lấy bản mới (thay đổi chưa lưu của bạn sẽ mất).';continue}
        m.at=data[0].updated_at}
      m.saved=js;m.statusDirty=false;n++;
    }catch(e){err='Không lưu được: '+(e.message||e)}
  }
  syncing=false;setSync(err||('Đã lưu lên máy chủ lúc '+clk()),!!err);
}
const localSave=save;
save=function(){if(CLOUD)scheduleSync();else localSave()};
window.addEventListener('beforeunload',e=>{if(CLOUD&&timer&&syncing===false&&document.getElementById('syncst')&&/chờ lưu/.test(ui.sync&&ui.sync[0]||'')){e.preventDefault();e.returnValue=''}});
/* ---------- đăng nhập ---------- */
function authUI(mode,msg){
  let a=document.getElementById('auth');if(!a){a=document.createElement('div');a.id='auth';document.body.appendChild(a)}
  const reg=mode==='reg';
  a.innerHTML='<div class="box"><h2>Ngân hàng câu hỏi thi</h2><div class="small" style="margin-bottom:6px">Bộ môn Lý luận TDTT · ĐH TDTT Bắc Ninh</div><div class="sw"><button class="btn '+(reg?'':'p')+'" data-c="authMode" data-id="login">Đăng nhập</button><button class="btn '+(reg?'p':'')+'" data-c="authMode" data-id="reg">Đăng ký</button></div>'
   +(reg?'<label>Họ và tên</label><input id="a_name"><label>Bộ môn</label><input id="a_bm" placeholder="Lý luận TDTT">':'')
   +'<label>Email</label><input id="a_mail" type="email" autocomplete="username"><label>Mật khẩu</label><input id="a_pw" type="password" autocomplete="'+(reg?'new':'current')+'-password" placeholder="Tối thiểu 6 ký tự">'
   +'<button class="btn p" style="width:100%" data-c="authGo" data-id="'+mode+'">'+(reg?'Tạo tài khoản':'Vào hệ thống')+'</button>'
   +(reg?'':'<div class="small" style="margin-top:10px"><a href="#" data-c="authReset">Quên mật khẩu?</a></div>')
   +(msg?'<div class="note '+(msg.bad?'b':'g')+'" style="margin-top:12px">'+esc(msg.t)+'</div>':'')+'</div>';
}
function pendingUI(){
  let a=document.getElementById('auth');if(!a){a=document.createElement('div');a.id='auth';document.body.appendChild(a)}
  a.innerHTML='<div class="box"><h2>Chờ phê duyệt</h2><p>Tài khoản <b>'+esc(me.email)+'</b> đã được tạo. Quản trị viên cần phê duyệt và phân công học phần trước khi thầy cô sử dụng.</p><div class="bar"><button class="btn p" data-c="authRetry">Kiểm tra lại</button><button class="btn" data-c="logout">Đăng xuất</button></div></div>';
}
async function afterLogin(){
  const {data:{user}}=await sb.auth.getUser();if(!user){authUI('login');return}
  const {data:p,error}=await sb.from('profiles').select('*').eq('id',user.id).single();
  if(error||!p){authUI('login',{bad:1,t:'Không đọc được hồ sơ người dùng. Hãy chắc chắn đã chạy file schema.sql. '+(error?error.message:'')});return}
  me=p;if(!p.approved){pendingUI();return}
  try{await fetchAll();if(isAdmin()||role()==='truongbm')await loadUsers()}catch(e){authUI('login',{bad:1,t:'Lỗi tải dữ liệu: '+e.message});return}
  const a=document.getElementById('auth');if(a)a.remove();ui.tab='info';render();setSync('Đã tải dữ liệu lúc '+clk());
}
async function loadUsers(){
  const [u,m]=await Promise.all([sb.from('profiles').select('*').order('created_at'),sb.from('course_members').select('*')]);
  cloudUsers=u.data||[];members=m.data||[];
}
/* ---------- giao diện ---------- */
const _side=renderSide;
renderSide=function(){
  if(!CLOUD){_side();return}
  const h=['<div class="userbox"><b>'+esc(me?me.full_name||me.email:'')+'</b>'+esc(me?ROLES[me.role]:'')+'<div class="bar" style="margin:8px 0 0"><button class="btn s" data-c="logout">Đăng xuất</button><button class="btn s" data-c="reload">Tải lại</button></div></div>','<h3>Học phần</h3>'];
  db.courses.forEach(c=>h.push('<div class="course '+(c.id===db.sel?'on':'')+'" data-c="sel" data-id="'+c.id+'"><b>'+esc(c.ten||'(Chưa đặt tên)')+'</b><span>'+esc(c.ma||'—')+' · '+c.tc+' TC · '+c.questions.filter(q=>q.st!=='Loại').length+' câu</span><span><span class="tag '+stColor(c.status)+'">'+esc(c.status||'')+'</span></span></div>'));
  if(!db.courses.length)h.push('<div class="small">Thầy cô chưa có học phần nào. Bấm “+ Thêm học phần của tôi” hoặc nhờ quản trị viên phân công.</div>');
  if(role())h.push('<div class="bar"><button class="btn p" data-c="addCourse">+ Thêm học phần của tôi</button></div>');
  h.push('<div id="syncst"></div><div class="bar"><button class="btn s" data-c="backup">Sao lưu file .json</button></div>');
  $('#side').innerHTML=h.join('');setSync.apply(null,ui.sync||['']);
};
const stColor=s=>s==='Đã nghiệm thu'||s==='Đã thẩm định'?'t-ok':s==='Chờ thẩm định'?'t-warn':s==='Cần chỉnh sửa'?'t-bad':'t-gray';
const _tabs=renderTabs;
renderTabs=function(){
  if(CLOUD){for(let i=TABS.length-1;i>=0;i--)if(['docs','ai','admin'].includes(TABS[i][0]))TABS.splice(i,1);TABS.push(['docs','7. Tài liệu'],['ai','8. Soạn bằng AI']);if(isAdmin())TABS.push(['admin','9. Quản trị']);if(ui.tab==='admin'&&!isAdmin())ui.tab='info'}
  _tabs();
};
const _body=renderBody;
renderBody=function(){
  _body();if(!CLOUD)return;const c=course();if(!c)return;
  if(ui.tab!=='admin')$('#body').insertAdjacentHTML('afterbegin',statusBar(c));
  applyLock(c);
};
function statusBar(c){
  const r=role(),st=c.status||'Đang biên soạn',b=[];
  if(r==='giangvien'&&(st==='Đang biên soạn'||st==='Cần chỉnh sửa'))b.push(['Chờ thẩm định','Gửi thẩm định']);
  if(r==='truongbm'||r==='admin'){
    if(st==='Chờ thẩm định'){b.push(['Cần chỉnh sửa','Trả về chỉnh sửa']);b.push(['Đã thẩm định','Xác nhận đã thẩm định'])}
    if(st==='Đã thẩm định'){b.push(['Cần chỉnh sửa','Trả về chỉnh sửa']);b.push(['Đã nghiệm thu','Nghiệm thu (NHCH-08)'])}
  }
  if(r==='admin'&&st!=='Đang biên soạn')b.push(['Đang biên soạn','Mở lại để biên soạn']);
  const lock=!canEdit(c);
  return '<div class="statusbar"><span>Trạng thái: <span class="tag '+stColor(st)+'">'+esc(st)+'</span></span><span class="grow small">'+(lock?'Học phần đang khóa chỉnh sửa với vai trò của thầy cô.':'Thầy cô có thể chỉnh sửa.')+'</span>'+b.map(x=>'<button class="btn s p" data-c="setStatus" data-id="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>';
}
const FREE_C=['tab','sel','openQ','goQ','genExam','dlExam','dlBank','dlMatrix','docDl','docDel','setStatus','backup','reload','logout'];
function applyLock(c){
  if(canEdit(c))return;
  document.querySelectorAll('#body [data-a],#body [data-c]').forEach(el=>{
    const a=el.dataset.a,k=el.dataset.c;
    if(k&&FREE_C.includes(k))return;
    if(a&&(/^(f\.|o\.|out\.|doc\.|de\.)/.test(a)))return;
    if(el.tagName==='DIV')return;el.disabled=true;
  });
}
/* ---------- tab Tài liệu ---------- */
async function loadDocs(cid){const {data,error}=await sb.from('documents').select('*').eq('course_id',cid).order('created_at',{ascending:false});docs[cid]=error?[]:data;if(error)alert(error.message);render()}
function vDocs(c){
  if(!docs[c.id]){loadDocs(c.id);return '<h2>Tài liệu của học phần</h2><div class="note">Đang tải danh sách…</div>'}
  const list=docs[c.id];
  const h=['<h2>Tài liệu của học phần</h2><div class="note">Tải lên đề cương chi tiết, giáo trình, tài liệu tham khảo… Các thầy cô được phân công học phần này và trưởng bộ môn cùng xem được. Tối đa 20 MB mỗi file.</div>'];
  h.push('<div class="row">'+field('Loại tài liệu',sel('doc.kind',DOCKINDS,ui.docKind||DOCKINDS[0]))+field('Chọn file (có thể chọn nhiều)','<input type="file" multiple data-a="doc.up">')+'</div>');
  h.push('<table style="margin-top:12px"><tr><th>Tên file</th><th style="width:190px">Loại</th><th style="width:90px">Dung lượng</th><th style="width:110px">Ngày tải</th><th style="width:130px"></th></tr>');
  list.forEach(d=>h.push('<tr><td>'+esc(d.name)+'</td><td>'+esc(d.kind||'')+'</td><td>'+(d.size?Math.max(1,Math.round(d.size/1024))+' KB':'')+'</td><td>'+new Date(d.created_at).toLocaleDateString('vi-VN')+'</td><td><button class="btn s" data-c="docDl" data-id="'+d.id+'">Tải về</button>'+((isAdmin()||d.uploaded_by===me.id)?' <button class="btn s d" data-c="docDel" data-id="'+d.id+'">Xóa</button>':'')+'</td></tr>'));
  if(!list.length)h.push('<tr><td colspan="5" class="small">Chưa có tài liệu.</td></tr>');
  h.push('</table>');return h.join('');
}
vDocs.needCourse=true;
const safeName=n=>n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').replace(/[^\w.\-]+/g,'_').slice(-90);
async function uploadDocs(files){
  const c=course();let ok=0,bad=[];
  for(const f of files){
    if(f.size>20*1024*1024){bad.push(f.name+' (quá 20 MB)');continue}
    const path=c.id+'/'+Date.now()+'_'+safeName(f.name);
    const u=await sb.storage.from('tai-lieu').upload(path,f);
    if(u.error){bad.push(f.name+': '+u.error.message);continue}
    const i=await sb.from('documents').insert({course_id:c.id,name:f.name,kind:ui.docKind||DOCKINDS[0],path,size:f.size});
    if(i.error){await sb.storage.from('tai-lieu').remove([path]);bad.push(f.name+': '+i.error.message)}else ok++;
  }
  if(bad.length)alert('Không tải lên được:\n'+bad.join('\n'));
  delete docs[c.id];render();
}
/* ---------- tab Quản trị ---------- */
function vAdmin(){
  const h=['<h2>Quản trị người dùng và phân công</h2><div class="note">Người mới đăng ký phải được duyệt (đánh dấu “Đã duyệt”) mới vào được hệ thống. Giảng viên chỉ thấy học phần được phân công; trưởng bộ môn xem được toàn bộ.</div>'];
  h.push('<h3 class="s">Người dùng</h3><table><tr><th>Họ tên</th><th>Email</th><th>Bộ môn</th><th style="width:210px">Vai trò</th><th style="width:90px">Đã duyệt</th></tr>');
  cloudUsers.forEach(u=>h.push('<tr><td>'+esc(u.full_name)+'</td><td>'+esc(u.email)+'</td><td>'+esc(u.bo_mon)+'</td><td>'+sel('ad.role',Object.keys(ROLES).map(k=>[k,ROLES[k]]),u.role,'data-id="'+u.id+'"')+'</td><td><input type="checkbox" data-a="ad.ok" data-id="'+u.id+'" '+(u.approved?'checked':'')+'></td></tr>'));
  h.push('</table><h3 class="s">Phân công học phần cho giảng viên</h3>');
  if(!db.courses.length)h.push('<div class="note w">Chưa có học phần. Bấm “+ Thêm học phần” ở thanh bên.</div>');
  const gv=cloudUsers.filter(u=>u.approved&&u.role==='giangvien');
  db.courses.forEach(c=>{
    h.push('<div class="card" style="border:1px solid #e2e8f0;border-radius:10px;padding:10px 14px;margin-bottom:10px"><b>'+esc(c.ten||'(Chưa đặt tên)')+'</b> <span class="small">'+esc(c.ma||'')+'</span><div class="cklist" style="margin-top:6px">'
     +(gv.length?gv.map(u=>'<label><input type="checkbox" data-a="ad.mem" data-id="'+c.id+'" data-u="'+u.id+'" '+(members.some(m=>m.course_id===c.id&&m.user_id===u.id)?'checked':'')+'> '+esc(u.full_name||u.email)+'</label>').join(''):'<span class="small">Chưa có giảng viên nào được duyệt.</span>')
     +'</div></div>');
  });
  h.push('<div class="bar"><button class="btn" data-c="adRefresh">Làm mới danh sách</button></div>');
  return h.join('');
}
window.EXTRA_VIEWS={docs:vDocs,admin:vAdmin,ai:vAI};
/* ---------- sự kiện ---------- */
const _demo=clicks.demo,_add=clicks.addCourse,_del=clicks.delCourse;
Object.assign(clicks,{
  authMode(el){authUI(el.dataset.id)},
  async authGo(el){
    const em=document.getElementById('a_mail').value.trim(),pw=document.getElementById('a_pw').value;
    if(!em||pw.length<6){authUI(el.dataset.id,{bad:1,t:'Nhập email và mật khẩu (tối thiểu 6 ký tự).'});return}
    if(el.dataset.id==='reg'){
      const name=document.getElementById('a_name').value.trim(),bm=document.getElementById('a_bm').value.trim();
      if(!name){authUI('reg',{bad:1,t:'Nhập họ và tên.'});return}
      const {data,error}=await sb.auth.signUp({email:em,password:pw,options:{data:{full_name:name,bo_mon:bm}}});
      if(error){authUI('reg',{bad:1,t:error.message});return}
      if(!data.session){authUI('login',{t:'Đã tạo tài khoản. Hãy mở email để xác nhận, rồi đăng nhập.'});return}
      afterLogin();
    }else{
      const {error}=await sb.auth.signInWithPassword({email:em,password:pw});
      if(error){authUI('login',{bad:1,t:error.message.includes('Invalid')?'Sai email hoặc mật khẩu.':error.message});return}
      afterLogin();
    }
  },
  async authReset(){const em=document.getElementById('a_mail').value.trim();if(!em){authUI('login',{bad:1,t:'Nhập email rồi bấm lại “Quên mật khẩu”.'});return}
    const {error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.href.split('#')[0]});authUI('login',error?{bad:1,t:error.message}:{t:'Đã gửi email đặt lại mật khẩu.'})},
  authRetry(){afterLogin()},
  async logout(){await sb.auth.signOut();me=null;db={courses:[],sel:null};meta={};docs={};authUI('login');$('#body').innerHTML='';$('#side').innerHTML='';$('#tabs').innerHTML=''},
  async reload(){if(!confirm('Tải lại dữ liệu từ máy chủ? Thay đổi chưa lưu trên máy này sẽ mất.'))return;try{await fetchAll();docs={};render();setSync('Đã tải lại lúc '+clk())}catch(e){alert(e.message)}},
  async setStatus(el){
    const c=course();if(!c)return;const nv=el.dataset.id;
    if(!confirm('Chuyển trạng thái học phần sang “'+nv+'”?'))return;
    clearTimeout(timer);await syncNow();const old=c.status;c.status=nv;(meta[c.id]=meta[c.id]||{}).statusDirty=true;await syncNow();
    if(/Không lưu|vừa được/.test((ui.sync||[''])[0])){c.status=old;meta[c.id].statusDirty=false}render();
  },
  async docDl(el){const d=(docs[course().id]||[]).find(x=>x.id===el.dataset.id);if(!d)return;const {data,error}=await sb.storage.from('tai-lieu').createSignedUrl(d.path,60,{download:d.name});if(error){alert(error.message);return}const a=document.createElement('a');a.href=data.signedUrl;a.download=d.name;document.body.appendChild(a);a.click();a.remove()},
  async docDel(el){const c=course();const d=(docs[c.id]||[]).find(x=>x.id===el.dataset.id);if(!d||!confirm('Xóa tài liệu “'+d.name+'”?'))return;await sb.storage.from('tai-lieu').remove([d.path]);const r=await sb.from('documents').delete().eq('id',d.id);if(r.error)alert(r.error.message);delete docs[c.id];render()},
  async adRefresh(){await loadUsers();render()},
  async delCourse(){if(!CLOUD)return _del();const c=course();if(!(isAdmin()||(c.status==='Đang biên soạn'&&me&&c.created_by===me.id))||!confirm('Xóa học phần “'+(c.ten||c.ma)+'” cùng toàn bộ câu hỏi và tài liệu? Nên sao lưu trước.'))return;
    const {data:ds}=await sb.from('documents').select('path').eq('course_id',c.id);if(ds&&ds.length)await sb.storage.from('tai-lieu').remove(ds.map(x=>x.path));
    const {error}=await sb.from('courses').delete().eq('id',c.id);if(error){alert(error.message);return}
    db.courses=db.courses.filter(x=>x.id!==c.id);delete meta[c.id];db.sel=db.courses[0]?db.courses[0].id:null;render()},
  demo(){if(!CLOUD)return _demo()},
  addCourse(){if(!CLOUD)return _add();if(!role())return;const c=newCourse();c.id=crypto.randomUUID();c.status='Đang biên soạn';c.created_by=me.id;db.courses.push(c);meta[c.id]={at:null,saved:'',isNew:true};db.sel=c.id;ui.tab='info';scheduleSync();render()}
});
Object.assign(acts,{
  'doc.kind':(c,el)=>{ui.docKind=el.value},
  'doc.up':(c,el)=>{const fs=[...el.files];el.value='';if(fs.length)uploadDocs(fs)},
  'ad.role':async(c,el)=>{const {error}=await sb.from('profiles').update({role:el.value}).eq('id',el.dataset.id);if(error){alert(error.message)}await loadUsers();render()},
  'ad.ok':async(c,el)=>{const {error}=await sb.from('profiles').update({approved:el.checked}).eq('id',el.dataset.id);if(error){alert(error.message)}await loadUsers();render()},
  'ad.mem':async(c,el)=>{const cid=el.dataset.id,uid_=el.dataset.u;const r=el.checked?await sb.from('course_members').insert({course_id:cid,user_id:uid_}):await sb.from('course_members').delete().eq('course_id',cid).eq('user_id',uid_);if(r.error)alert(r.error.message);await loadUsers();render()}
});
// khi học phần mới tạo ở chế độ cloud: học phần tải về từ máy chủ khi chuyển sang tab
const _selClick=clicks.sel;clicks.sel=function(el){_selClick(el)};

/* ---------- Soạn câu hỏi bằng AI (Edge Function nhch-ai) ---------- */
const AI_EXT=/\.(docx|txt|md)$/i;
function aiS(c){
  const a=ui.ai=ui.ai||{text:'',dang:'TN',clo:'',nd:'',muc:'B2',n:5,diem:1,nhom:1,busy:false,msg:'',sel:{}};
  if(!c.clos.find(x=>x.id===a.clo))a.clo=c.clos[0]?c.clos[0].id:'';return a;
}
function pickSource(text,nd,clo,max){
  max=max||30000;text=text||'';if(text.length<=max)return text;
  const lines=text.split('\n'),ndl=(nd||'').toLowerCase().trim();
  if(ndl){const i=lines.findIndex(l=>l.toLowerCase().trim().startsWith(ndl));
    if(i>=0){let j=lines.findIndex((l,k)=>k>i&&/^\s*(chương|chuong)\s*[\dIVX]+/i.test(l)&&!l.toLowerCase().trim().startsWith(ndl));if(j<0)j=lines.length;const t=lines.slice(i,j).join('\n');if(t.length>=300)return t.slice(0,max)}}
  const kw=[...new Set(((nd||'')+' '+(clo||'')).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>2))];
  const ps=text.split(/\n+/).map((t,i)=>({t,i,s:kw.reduce((x,w)=>x+(t.toLowerCase().includes(w)?1:0),0)})).filter(p=>p.t.trim().length>40).sort((x,y)=>y.s-x.s);
  let tot=0;const pick=[];for(const p of ps){if(tot+p.t.length>max)continue;pick.push(p);tot+=p.t.length}
  return pick.sort((x,y)=>x.i-y.i).map(p=>p.t).join('\n');
}
async function extractFile(d){
  const {data,error}=await sb.storage.from('tai-lieu').download(d.path);if(error)throw new Error(error.message);
  if(/\.(txt|md)$/i.test(d.name))return await data.text();
  if(/\.docx$/i.test(d.name)){if(!window.mammoth)throw new Error('Thiếu thư viện đọc .docx');const r=await mammoth.extractRawText({arrayBuffer:await data.arrayBuffer()});return r.value}
  throw new Error('Chưa hỗ trợ đọc '+d.name+' (dùng .docx, .txt hoặc .md)');
}
function fixKeys(keys,diem){
  keys=keys.map(k=>({y:k.y,d:Math.min(1,Math.max(0.25,Math.round((+k.d||0.25)*4)/4))}));
  if(!keys.length)return keys;const sum=keys.reduce((s,k)=>s+k.d,0),diff=Math.round((diem-sum)*100)/100;
  if(Math.abs(diff)>0.001){const l=keys[keys.length-1],nd=Math.round((l.d+diff)*100)/100;if(nd>=0.25&&nd<=1)l.d=nd}
  return keys;
}
function addAI(c,p,list){
  let k=0;
  list.forEach(r=>{
    const q=newQ(c,p.dang);q.clo=p.clo;q.noiDung=p.noiDung;q.muc=p.muc;q.kho=r.kho||'Trung bình';q.diem=p.dang==='TN'?0.25:p.diem;q.nhom=p.nhom||1;
    q.cauHoi=r.cauHoi;q.canCu=r.canCu||'[cần kiểm tra]';q.ai=true;q.st='Nháp';
    if(p.dang==='TN'){q.pa=r.pa;q.dung=r.dung;q.key=[]}else q.key=fixKeys(r.key||[],q.diem);
    c.questions.unshift(q);k++;
  });
  return k;
}
async function aiCall(c,p){
  const cl=c.clos.find(x=>x.id===p.clo);
  const {data,error}=await sb.functions.invoke('nhch-ai',{body:{course_id:c.id,tenHP:c.ten,clo:(cl?cl.id+': '+cl.nd:p.clo),dang:p.dang,n:p.n,muc:p.muc,diem:p.diem,noiDung:p.noiDung,source:p.source}});
  if(error){let m=error.message;try{const j=await error.context.json();m=j.error||m}catch(e){}throw new Error(m)}
  if(data&&data.error)throw new Error(data.error);
  return data.questions||[];
}
const AI_WARN='Đoạn tài liệu sẽ được GỬI RA DỊCH VỤ AI BÊN NGOÀI (Claude) để soạn bản nháp. NHCH là tài liệu “Tối mật”: chỉ tiếp tục nếu thầy cô được phép dùng tài liệu này như vậy. Tiếp tục?';
function vAI(c){
  const a=aiS(c);
  if(!docs[c.id]){loadDocs(c.id)}
  const dl=(docs[c.id]||[]).filter(d=>AI_EXT.test(d.name));
  const h=['<h2>Soạn bản nháp câu hỏi bằng AI</h2><div class="note w">AI chỉ soạn <b>bản nháp</b> từ tài liệu thầy cô cung cấp. Mọi câu đều ở trạng thái “Nháp”, gắn nhãn AI, và <b>phải được giảng viên thẩm định</b> (TC1–TC8) mới tính vào ngân hàng. Nội dung đoạn tài liệu được gửi tới dịch vụ AI bên ngoài.</div>'];
  if(!c.clos.length)return h.join('')+'<div class="note b">Hãy nhập CLO ở tab 1 trước.</div>';
  h.push('<h3 class="s">1. Nguồn nội dung</h3>');
  h.push(dl.length?'<div class="cklist">'+dl.map(d=>'<label><input type="checkbox" data-a="ai.sel" data-id="'+d.id+'" '+(a.sel[d.id]?'checked':'')+'> '+esc(d.name)+'</label>').join('')+'</div><div class="bar"><button class="btn" data-c="aiRead" '+(a.busy?'disabled':'')+'>Đọc nội dung các tài liệu đã chọn</button></div>':'<div class="small">Chưa có tài liệu .docx/.txt/.md nào ở tab “Tài liệu” (chưa đọc được PDF). Có thể dán trực tiếp nội dung vào ô dưới.</div>');
  h.push('<label>Đoạn tài liệu dùng để soạn câu hỏi ('+(a.text||'').length.toLocaleString('vi-VN')+' ký tự; có thể dán hoặc sửa)</label><textarea data-a="ai.text" style="min-height:150px">'+esc(a.text)+'</textarea>');
  h.push('<h3 class="s">2. Yêu cầu</h3><div class="row">'+field('Dạng câu',sel('ai.dang',[['TN','Trắc nghiệm'],['TL','Tự luận'],['VD','Vấn đáp']],a.dang))+field('CLO',sel('ai.clo',c.clos.map(o=>o.id),a.clo))+field('Nội dung/chương',c.noiDung.length?sel('ai.nd',[['','(chọn)']].concat(c.noiDung.map(n=>[n,n])),a.nd):inp('ai.nd',a.nd))+field('Mức độ',sel('ai.muc',SCALE.B,a.muc))+field('Số câu (tối đa 10)',inp('ai.n',a.n))+(a.dang==='TN'?'':field('Điểm mỗi câu',inp('ai.diem',fmt(a.diem))))+(a.dang==='TL'?field('Nhóm câu',sel('ai.nhom',[1,2,3,4],a.nhom)):'')+'</div>');
  h.push('<div class="bar"><button class="btn p" data-c="aiGen" '+(a.busy?'disabled':'')+'>Soạn câu hỏi</button><button class="btn" data-c="aiMatrix" '+(a.busy?'disabled':'')+'>Soạn đủ số câu còn thiếu theo ma trận</button></div>');
  if(a.msg)h.push('<div class="note '+(/^Lỗi/.test(a.msg)?'b':'g')+'">'+esc(a.msg)+'</div>');
  return h.join('');
}
vAI.needCourse=true;
Object.assign(clicks,{
  async aiRead(){
    const c=course(),a=aiS(c);const sel_=(docs[c.id]||[]).filter(d=>a.sel[d.id]);
    if(!sel_.length){alert('Hãy tích chọn ít nhất một tài liệu.');return}
    a.busy=true;a.msg='Đang đọc tài liệu…';render();let out=[],bad=[];
    for(const d of sel_){try{out.push('=== '+d.name+' ===\n'+await extractFile(d))}catch(e){bad.push(e.message)}}
    a.text=out.join('\n\n');a.busy=false;a.msg=(out.length?'Đã đọc '+out.length+' tài liệu ('+a.text.length.toLocaleString('vi-VN')+' ký tự). ':'')+(bad.length?'Lỗi: '+bad.join('; '):'');render();
  },
  async aiGen(){
    const c=course(),a=aiS(c);if(!canEdit(c)){alert('Học phần đang khóa chỉnh sửa.');return}
    if((a.text||'').trim().length<200){alert('Hãy đọc tài liệu hoặc dán đoạn nội dung (ít nhất ~200 ký tự).');return}
    if(!confirm(AI_WARN))return;
    const cl=c.clos.find(x=>x.id===a.clo);a.busy=true;a.msg='Đang soạn '+a.n+' câu…';render();
    try{const qs=await aiCall(c,{dang:a.dang,n:Math.min(10,Math.max(1,+a.n||1)),muc:a.muc,diem:num(a.diem)||1,clo:a.clo,noiDung:a.nd,source:pickSource(a.text,a.nd,cl&&cl.nd)});
      const k=addAI(c,{dang:a.dang,muc:a.muc,diem:num(a.diem)||1,clo:a.clo,noiDung:a.nd,nhom:+a.nhom||1},qs);a.msg='Đã thêm '+k+' câu nháp (nhãn AI). Mở tab “Câu hỏi” để rà soát và thẩm định.'}
    catch(e){a.msg='Lỗi: '+e.message}
    a.busy=false;save();render();
  },
  async aiMatrix(){
    const c=course(),a=aiS(c);if(!canEdit(c)){alert('Học phần đang khóa chỉnh sửa.');return}
    if((a.text||'').trim().length<200){alert('Hãy đọc tài liệu hoặc dán nội dung trước.');return}
    const jobs=[];c.matrix.forEach(r=>{const have=c.questions.filter(q=>q.st!=='Loại'&&q.clo===r.clo&&(q.noiDung||'')===(r.nd||'')&&q.muc===r.muc).length;const need=(+r.so||0)-have;if(need>0)jobs.push({r,need})});
    let total=jobs.reduce((s,j)=>s+j.need,0);if(!total){alert('Ma trận đã đủ số câu (hoặc chưa có ma trận).');return}
    const cap=60;if(total>cap&&!confirm('Còn thiếu '+total+' câu; mỗi lần chỉ soạn tối đa '+cap+' câu. Tiếp tục với '+cap+' câu đầu?'))return;
    if(!confirm('Sẽ soạn khoảng '+Math.min(total,cap)+' câu '+a.dang+' theo ma trận.\n\n'+AI_WARN))return;
    let made=0,err=null;a.busy=true;render();
    outer:for(const j of jobs){let need=j.need;const cl=c.clos.find(x=>x.id===j.r.clo);
      while(need>0&&made<cap){const n=Math.min(need,8,cap-made);a.msg='Đang soạn… đã có '+made+' câu';render();
        try{const qs=await aiCall(c,{dang:a.dang,n,muc:j.r.muc,diem:num(a.diem)||1,clo:j.r.clo,noiDung:j.r.nd,source:pickSource(a.text,j.r.nd,cl&&cl.nd)});
          const k=addAI(c,{dang:a.dang,muc:j.r.muc,diem:num(a.diem)||1,clo:j.r.clo,noiDung:j.r.nd,nhom:+a.nhom||1},qs);made+=k;need-=k;if(!k)break}
        catch(e){err=e.message;break outer}}}
    a.msg=(err?'Lỗi: '+err+'. ':'')+'Đã thêm '+made+' câu nháp (nhãn AI). Mở tab “Tự kiểm tra” để xem độ bao phủ.';a.busy=false;save();render();
  }
});
Object.assign(acts,{
  'ai.text':(c,el)=>{aiS(c).text=el.value},'ai.clo':(c,el)=>{aiS(c).clo=el.value},'ai.nd':(c,el)=>{aiS(c).nd=el.value},'ai.muc':(c,el)=>{aiS(c).muc=el.value},
  'ai.n':(c,el)=>{aiS(c).n=Math.min(10,Math.max(1,parseInt(el.value)||1))},'ai.diem':(c,el)=>{aiS(c).diem=num(el.value)||1},'ai.nhom':(c,el)=>{aiS(c).nhom=+el.value},
  'ai.dang':(c,el)=>{const a=aiS(c);a.dang=el.value;render()},'ai.sel':(c,el)=>{aiS(c).sel[el.dataset.id]=el.checked}
});
/* ---------- khởi động ---------- */
if(CLOUD){const l=document.querySelector('.lock');if(l)l.textContent='🔒 Dữ liệu lưu trên máy chủ riêng của khoa, chỉ người được cấp tài khoản và phân công mới xem được. NHCH là tài liệu “Tối mật”: không chia sẻ tài khoản, không chuyển nội dung ra ngoài phạm vi công việc.'}
(async function boot(){
  if(!CLOUD){render();return}
  sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true}});
  db={courses:[],sel:null};
  sb.auth.onAuthStateChange((ev)=>{if(ev==='PASSWORD_RECOVERY'){const p=prompt('Nhập mật khẩu mới (tối thiểu 6 ký tự):');if(p&&p.length>=6)sb.auth.updateUser({password:p}).then(r=>alert(r.error?r.error.message:'Đã đổi mật khẩu.'))}});
  const {data:{session}}=await sb.auth.getSession();
  if(session)afterLogin();else authUI('login');
})();
