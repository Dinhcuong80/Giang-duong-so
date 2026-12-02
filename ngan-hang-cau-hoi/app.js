'use strict';
/* Xây dựng ngân hàng câu hỏi thi — dữ liệu chỉ lưu trong trình duyệt (localStorage) */
const KEY='nhch_v1';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,9);
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isNaN(n)?0:n};
const fmt=n=>String(+(+n).toFixed(2)).replace('.',',');
const pad=n=>String(n).padStart(2,'0');
const TYPES={TL:'Tự luận',TN:'Trắc nghiệm',VD:'Vấn đáp',TH:'Thực hành',BT:'Bài tập',TLU:'Tiểu luận',DA:'Dự án'};
const SCALE={B:['B1','B2','B3','B4','B5','B6'],D:['D1','D2','D3','D4','D5'],K:['K1','K2','K3','K4','K5']};
const ALLMUC=[].concat(SCALE.B,SCALE.D,SCALE.K);
const MIN={TL:[20,30],VD:[30,40],TN:[100,150],TLU:[10,25],BT:[10,25],TH:[7,9],DA:[10,25]};
const TCS=[['TC1','Chính xác chuyên môn'],['TC2','Phù hợp CLO'],['TC3','Đúng nội dung/chủ đề'],['TC4','Đúng thang đo/mức độ'],['TC5','Phù hợp trình độ'],['TC6','Rõ ràng, không đa nghĩa'],['TC7','Đáp án/rubric chính xác, chấm được'],['TC8','Không trùng lặp']];
const STATUS=['Nháp','Đạt','Cần sửa','Loại'];
const KHO=['Dễ','Trung bình','Khó'];
const HIGH=['phân tích','so sánh','đánh giá','lựa chọn','xây dựng','thiết kế','lập kế hoạch','đề xuất','vận dụng','tính','giải quyết','phê phán'];

let OPTS=(()=>{const d={size:26,header:true,answers:true};try{return Object.assign(d,JSON.parse(localStorage.getItem('nhch_opts')))}catch(e){return d}})();
let db=load(); let ui={tab:'info',qid:null,f:{dang:'',clo:'',st:'',q:''},exam:null};
function load(){try{const d=JSON.parse(localStorage.getItem(KEY));if(d&&Array.isArray(d.courses))return d}catch(e){}return{courses:[],sel:null}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){alert('Không lưu được dữ liệu vào trình duyệt: '+e.message)}}
const course=()=>db.courses.find(c=>c.id===db.sel)||null;
function newCourse(){return{id:uid(),ten:'',ma:'',tc:2,hinhThuc:['TL'],nganh:'',khoaHoc:'K62',namHoc:'',hocKy:'',giangVien:'',phienBan:'V1',nam:new Date().getFullYear(),thoiGian:60,clos:[],noiDung:[],matrix:[],questions:[],counters:{},de:{tl:[{nhom:1,diem:3},{nhom:2,diem:3},{nhom:3,diem:4}],tnSo:40,tnDiem:0.25,chiDat:true}}}
const minFor=(c,t)=>{const m=MIN[t];if(!m)return 0;return c.tc>=3?m[1]:m[0]};
const cloNum=id=>{const m=String(id).match(/\d+/);return m?pad(+m[0]):'00'};
function newQ(c,dang){
  const clo=c.clos[0]?c.clos[0].id:'';const aa=cloNum(clo);const k=dang+'-'+aa;
  c.counters[k]=(c.counters[k]||0)+1;
  return{id:uid(),ma:dang+'-'+(c.ma||'HP')+'-'+aa+'-'+pad(c.counters[k]),dang,nhom:1,clo,cloPhu:'',noiDung:'',thangDo:'B',muc:dang==='TH'?'D2':'B2',kho:'Trung bình',diem:dang==='TN'?0.25:1,cauHoi:'',pa:['','','',''],dung:0,key:[{y:'',d:dang==='TN'?0.25:1}],canCu:'',ghiChu:'',tc:{},st:'Nháp'}
}
/* ---------- kiểm tra ---------- */
function checkQ(c,q){
  const e=[],w=[];
  if(!q.cauHoi.trim())e.push('Chưa nhập nội dung câu hỏi.');
  if(!q.clo)e.push('Chưa chọn CLO chính.');
  if(!q.noiDung.trim())e.push('Chưa ghi nội dung/chủ đề.');
  if(!q.canCu.trim())w.push('Chưa ghi căn cứ/tài liệu tham khảo.');
  if(q.dang==='TN'){
    if(q.pa.some(p=>!p.trim()))e.push('Trắc nghiệm cần đủ 4 phương án.');
    if(q.pa.some(p=>/tất cả (các )?(đáp án|phương án)?\s*(đều )?(đúng|sai)|cả .* đều (đúng|sai)/i.test(p)))w.push('Không dùng “tất cả đều đúng/sai” (trừ khi được yêu cầu).');
    if(new Set(q.pa.map(p=>p.trim().toLowerCase())).size<4)w.push('Có phương án trùng nhau.');
  }else{
    const ks=q.key.filter(k=>k.y.trim());
    if(!ks.length)e.push('Chưa có đáp án/ý chấm điểm.');
    const sum=ks.reduce((s,k)=>s+num(k.d),0);
    if(ks.length&&Math.abs(sum-num(q.diem))>0.001)e.push('Tổng điểm các ý ('+fmt(sum)+') khác điểm của câu ('+fmt(q.diem)+').');
    ks.forEach((k,i)=>{const d=num(k.d);if(d<0.25||d>1)w.push('Ý '+(i+1)+' có điểm '+fmt(d)+' ngoài khoảng 0,25–1.')});
  }
  if(num(q.diem)<=0)e.push('Điểm của câu phải lớn hơn 0.');
  const t=(q.cauHoi||'').toLowerCase();
  const hi=HIGH.some(v=>t.includes(v));
  if(['B1','B2'].includes(q.muc)&&hi)w.push('Mức '+q.muc+' nhưng câu có động từ mức cao: kiểm tra lại thang đo.');
  if(['B4','B5','B6'].includes(q.muc)&&!hi)w.push('Mức '+q.muc+' nhưng câu chưa thấy động từ phân tích/đánh giá/vận dụng: kiểm tra lại thang đo.');
  const wd=s=>new Set(s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(x=>x.length>1));
  const a=wd(q.cauHoi);
  c.questions.forEach(o=>{if(o.id===q.id||o.st==='Loại'||o.dang!==q.dang)return;const b=wd(o.cauHoi);if(a.size<4||b.size<4)return;let i=0;a.forEach(x=>{if(b.has(x))i++});if(i/(a.size+b.size-i)>=0.8)w.push('Gần trùng với câu '+o.ma+'.')});
  const tcOk=TCS.every(([k])=>q.tc[k]);
  return{e,w,tcOk};
}
function coverage(c){
  const act=c.questions.filter(q=>q.st==='Đạt');
  const cell=(clo,nd,m)=>[clo,nd||'',m].join('|');
  const tgt={};c.matrix.forEach(r=>{const k=cell(r.clo,r.nd,r.muc);tgt[k]=(tgt[k]||0)+(+r.so||0)});
  const got={};act.forEach(q=>{const k=cell(q.clo,q.noiDung,q.muc);got[k]=(got[k]||0)+1});
  let T=0,G=0;Object.keys(tgt).forEach(k=>{T+=tgt[k];G+=Math.min(tgt[k],got[k]||0)});
  const dim=(keyFn,tgtRows,qKey)=>{const t={},g={};tgtRows.forEach(r=>{const k=keyFn(r);t[k]=(t[k]||0)+(+r.so||0)});act.forEach(q=>{const k=qKey(q);g[k]=(g[k]||0)+1});let T2=0,G2=0;const items=Object.keys(t).map(k=>{T2+=t[k];G2+=Math.min(t[k],g[k]||0);return{k,t:t[k],g:g[k]||0}});return{T:T2,G:G2,items}};
  return{total:{T,G},clo:dim(r=>r.clo,c.matrix,q=>q.clo),nd:dim(r=>r.nd,c.matrix.filter(r=>r.nd),q=>q.noiDung),muc:dim(r=>r.muc,c.matrix,q=>q.muc)};
}
const pct=(g,t)=>t?Math.round(g/t*1000)/10:0;
function covTag(p){return p>=100?'t-ok':p>=90?'t-warn':'t-bad'}
function stTag(s){return s==='Đạt'?'t-ok':s==='Cần sửa'?'t-warn':s==='Loại'?'t-bad':'t-gray'}
/* ---------- giao diện ---------- */
function render(){renderSide();renderTabs();renderBody()}
function renderSide(){
  const h=['<h3>Học phần của tôi</h3>'];
  db.courses.forEach(c=>{const n=c.questions.filter(q=>q.st!=='Loại').length;h.push('<div class="course '+(c.id===db.sel?'on':'')+'" data-c="sel" data-id="'+c.id+'"><b>'+esc(c.ten||'(Chưa đặt tên)')+'</b><span>'+esc(c.ma||'—')+' · '+c.tc+' TC · '+n+' câu</span></div>')});
  if(!db.courses.length)h.push('<div class="small">Chưa có học phần nào. Bấm “Thêm học phần” để bắt đầu.</div>');
  h.push('<div class="bar"><button class="btn p" data-c="addCourse">+ Thêm học phần</button></div>');
  h.push('<div class="bar"><button class="btn s" data-c="demo">Nạp học phần mẫu</button><button class="btn s" data-c="backup">Sao lưu</button><label class="btn s" style="margin:0">Khôi phục<input type="file" accept=".json" data-a="restore" hidden></label></div>');
  h.push('<div class="small">Sao lưu ra file .json để chuyển sang máy khác hoặc gửi cho trưởng bộ môn. Khôi phục sẽ gộp vào danh sách hiện có.</div>');
  $('#side').innerHTML=h.join('');
}
const TABS=[['info','1. Học phần & CLO'],['matrix','2. Ma trận NHCH-03'],['qs','3. Câu hỏi'],['check','4. Tự kiểm tra'],['exam','5. Tổ hợp đề'],['out','6. Xuất Word']];
function renderTabs(){$('#tabs').innerHTML=TABS.map(t=>'<button class="tab '+(ui.tab===t[0]?'on':'')+'" data-c="tab" data-id="'+t[0]+'">'+t[1]+'</button>').join('')}
function renderBody(){
  const c=course();
  const X=window.EXTRA_VIEWS||{};
  if(X[ui.tab]&&(c||!X[ui.tab].needCourse)){$('#body').innerHTML=X[ui.tab](c);return}
  if(!c){$('#body').innerHTML='<div class="empty"><h2>Chào thầy cô</h2><p>Công cụ giúp xây dựng ngân hàng câu hỏi thi theo Quy định NHCH 2026: lập ma trận, soạn câu hỏi, tự kiểm tra độ bao phủ, xuất file Word và tổ hợp đề.</p><p><button class="btn p" data-c="addCourse">+ Thêm học phần đầu tiên</button> <button class="btn" data-c="demo">Xem học phần mẫu</button></p></div>';return}
  const f={info:vInfo,matrix:vMatrix,qs:vQs,check:vCheck,exam:vExam,out:vOut}[ui.tab];
  $('#body').innerHTML=f(c);
}
const inp=(a,v,x)=>'<input data-a="'+a+'" value="'+esc(v)+'" '+(x||'')+'>';
const field=(l,h)=>'<div><label>'+l+'</label>'+h+'</div>';
function sel(a,opts,v,extra){return '<select data-a="'+a+'" '+(extra||'')+'>'+opts.map(o=>{const val=Array.isArray(o)?o[0]:o,lab=Array.isArray(o)?o[1]:o;return '<option value="'+esc(val)+'"'+(String(val)===String(v)?' selected':'')+'>'+esc(lab)+'</option>'}).join('')+'</select>'}
function vInfo(c){
  const h=['<h2>Thông tin học phần</h2><div class="row">',
   field('Tên học phần (đúng như CTĐT)',inp('c.ten',c.ten)),field('Mã học phần (đúng như CTĐT)',inp('c.ma',c.ma)),
   field('Số tín chỉ',sel('c.tc',[1,2,3,4,5],c.tc)),field('Ngành / CTĐT',inp('c.nganh',c.nganh)),field('Khóa',inp('c.khoaHoc',c.khoaHoc)),
   field('Năm học',inp('c.namHoc',c.namHoc,'placeholder="2029 – 2030"')),field('Học kỳ',inp('c.hocKy',c.hocKy)),field('Giảng viên biên soạn',inp('c.giangVien',c.giangVien)),
   field('Phiên bản',inp('c.phienBan',c.phienBan)),field('Năm xây dựng',inp('c.nam',c.nam)),field('Thời gian làm bài (phút)',inp('c.thoiGian',c.thoiGian)),'</div>'];
  h.push('<h3 class="s">Hình thức thi theo đề cương</h3><div class="chk">'+Object.keys(TYPES).map(t=>'<label><input type="checkbox" data-a="c.ht" data-v="'+t+'" '+(c.hinhThuc.includes(t)?'checked':'')+'> '+TYPES[t]+'</label>').join('')+'</div>');
  h.push('<h3 class="s">Chuẩn đầu ra học phần (CLO)</h3><table><tr><th style="width:90px">Mã CLO</th><th>Nội dung CLO</th><th style="width:110px">Trọng số (%)</th><th style="width:60px"></th></tr>');
  c.clos.forEach((o,i)=>h.push('<tr><td>'+inp('clo.id',o.id,'data-i="'+i+'"')+'</td><td>'+inp('clo.nd',o.nd,'data-i="'+i+'"')+'</td><td>'+inp('clo.w',o.w,'data-i="'+i+'"')+'</td><td><button class="btn s d" data-c="delClo" data-i="'+i+'">Xóa</button></td></tr>'));
  h.push('</table><div class="bar"><button class="btn" data-c="addClo">+ Thêm CLO</button></div>');
  const tw=c.clos.reduce((s,o)=>s+num(o.w),0);if(c.clos.length&&Math.abs(tw-100)>0.01)h.push('<div class="note w">Tổng trọng số CLO hiện là '+fmt(tw)+'% (nên bằng 100%).</div>');
  h.push('<h3 class="s">Nội dung / chương của học phần</h3><table><tr><th>Tên nội dung (dùng để lập ma trận và kiểm tra độ bao phủ)</th><th style="width:60px"></th></tr>');
  c.noiDung.forEach((o,i)=>h.push('<tr><td>'+inp('nd.ten',o,'data-i="'+i+'"')+'</td><td><button class="btn s d" data-c="delNd" data-i="'+i+'">Xóa</button></td></tr>'));
  h.push('</table><div class="bar"><button class="btn" data-c="addNd">+ Thêm nội dung</button><button class="btn d" data-c="delCourse">Xóa học phần này</button></div>');
  return h.join('');
}
function vMatrix(c){
  const h=['<h2>Ma trận NHCH-03</h2><div class="note">Ma trận xác định số câu cần có theo CLO, nội dung và mức độ. Duyệt ma trận trước, rồi mới biên soạn câu hỏi.</div>'];
  if(!c.clos.length)return h.join('')+'<div class="note w">Hãy nhập CLO ở tab 1 trước.</div>';
  const tot=c.matrix.reduce((s,r)=>s+(+r.so||0),0);
  h.push('<div class="bar"><span>Tổng số câu theo ma trận: <b>'+tot+'</b></span><button class="btn" data-c="autoMx">Tạo ma trận gợi ý theo trọng số CLO</button></div>');
  h.push('<table><tr><th style="width:110px">CLO</th><th>Nội dung</th><th style="width:100px">Thang đo</th><th style="width:100px">Mức độ</th><th style="width:90px">Số câu</th><th style="width:60px"></th></tr>');
  c.matrix.forEach((r,i)=>h.push('<tr><td>'+sel('mx.clo',c.clos.map(o=>o.id),r.clo,'data-i="'+i+'"')+'</td><td>'+sel('mx.nd',[['','(chưa chia theo nội dung)']].concat(c.noiDung.map(n=>[n,n])),r.nd,'data-i="'+i+'"')+'</td><td>'+sel('mx.th',['B','D','K'],r.th||r.muc[0],'data-i="'+i+'"')+'</td><td>'+sel('mx.muc',SCALE[r.th||r.muc[0]],r.muc,'data-i="'+i+'"')+'</td><td>'+inp('mx.so',r.so,'data-i="'+i+'"')+'</td><td><button class="btn s d" data-c="delMx" data-i="'+i+'">Xóa</button></td></tr>'));
  h.push('</table><div class="bar"><button class="btn" data-c="addMx">+ Thêm dòng</button></div>');
  h.push('<h3 class="s">Tổng hợp theo CLO</h3><table><tr><th>CLO</th><th>Trọng số CLO</th><th>Số câu theo ma trận</th><th>Tỷ lệ số câu</th></tr>');
  c.clos.forEach(o=>{const n=c.matrix.filter(r=>r.clo===o.id).reduce((s,r)=>s+(+r.so||0),0);h.push('<tr><td>'+esc(o.id)+'</td><td>'+fmt(num(o.w))+'%</td><td>'+n+'</td><td>'+(tot?fmt(n/tot*100):0)+'%</td></tr>')});
  h.push('</table>');
  const need=c.hinhThuc.map(t=>[t,minFor(c,t)]).filter(x=>x[1]);
  need.forEach(([t,m])=>{const n=c.matrix.length?tot:0;h.push('<div class="note '+(tot>=m?'g':'w')+'">Quy mô tối thiểu '+TYPES[t]+' ('+c.tc+' tín chỉ): '+m+' câu/nội dung. Ma trận hiện có '+tot+'.'+(tot<m?' Cần bổ sung.':'')+'</div>')});
  return h.join('');
}
function filteredQs(c){const f=ui.f;return c.questions.filter(q=>(!f.dang||q.dang===f.dang)&&(!f.clo||q.clo===f.clo)&&(!f.st||q.st===f.st)&&(!f.q||(q.ma+' '+q.cauHoi).toLowerCase().includes(f.q.toLowerCase())))}
function vQs(c){
  if(!c.clos.length)return '<h2>Câu hỏi</h2><div class="note w">Hãy nhập CLO ở tab 1 trước khi soạn câu hỏi.</div>';
  const list=filteredQs(c);
  const h=['<h2>Câu hỏi ('+c.questions.filter(q=>q.st!=='Loại').length+')</h2><div class="two"><div>'];
  h.push('<div class="bar">'+sel('f.dang',[['','Mọi dạng']].concat(Object.keys(TYPES).map(t=>[t,TYPES[t]])),ui.f.dang)+sel('f.clo',[['','Mọi CLO']].concat(c.clos.map(o=>o.id)),ui.f.clo)+'</div><div class="bar">'+sel('f.st',[['','Mọi trạng thái']].concat(STATUS),ui.f.st)+'<input data-a="f.q" placeholder="Tìm trong câu hỏi…" value="'+esc(ui.f.q)+'"></div>');
  h.push('<div class="bar">'+Object.keys(TYPES).filter(t=>c.hinhThuc.includes(t)||t==='TL'||t==='TN').map(t=>'<button class="btn s p" data-c="addQ" data-t="'+t+'">+ '+TYPES[t]+'</button>').join('')+'</div><div class="qlist">');
  list.forEach(q=>h.push('<div class="q" data-c="openQ" data-id="'+q.id+'" '+(ui.qid===q.id?'style="border-color:#2f4590;background:#f4f7ff"':'')+'><div class="h"><b class="mono">'+esc(q.ma)+'</b><span class="tag '+stTag(q.st)+'">'+q.st+'</span>'+(q.ai?'<span class="tag t-gray">AI</span>':'')+'<span class="small">'+q.clo+' · '+q.muc+' · '+fmt(q.diem)+'đ</span></div><div class="t">'+esc(q.cauHoi||'(chưa có nội dung)')+'</div></div>'));
  if(!list.length)h.push('<div class="empty">Chưa có câu hỏi phù hợp.</div>');
  h.push('</div></div><div>'+qEditor(c)+'</div></div>');
  return h.join('');
}
function qEditor(c){
  const q=c.questions.find(x=>x.id===ui.qid);if(!q)return '<div class="empty">Chọn một câu để sửa, hoặc thêm câu mới.</div>';
  const r=checkQ(c,q);const I=(k,l,x)=>field(l,inp('q.'+k,q[k],x));
  const h=['<h3 class="s" style="margin-top:0">Câu <span class="mono">'+esc(q.ma)+'</span> <span class="small">· '+TYPES[q.dang]+'</span></h3><div class="row">'];
  h.push(field('CLO chính',sel('q.clo',c.clos.map(o=>o.id),q.clo)),field('CLO phụ (nếu có)',sel('q.cloPhu',[['','—']].concat(c.clos.map(o=>o.id)),q.cloPhu)));
  h.push(field('Nội dung/chủ đề',c.noiDung.length?sel('q.noiDung',[['','(chọn)']].concat(c.noiDung.map(n=>[n,n])),q.noiDung):inp('q.noiDung',q.noiDung)));
  h.push(field('Thang đo / mức độ',sel('q.muc',ALLMUC,q.muc)),field('Mức khó dự kiến',sel('q.kho',KHO,q.kho)),I('diem','Điểm của câu'));
  if(q.dang==='TL')h.push(field('Nhóm câu (trong đề)',sel('q.nhom',[1,2,3,4],q.nhom)));
  h.push('</div>');
  h.push('<h3 class="s">Câu hỏi / yêu cầu</h3><textarea data-a="q.cauHoi" style="min-height:110px">'+esc(q.cauHoi)+'</textarea>');
  if(q.dang==='TN'){
    h.push('<h3 class="s">4 phương án (chọn đáp án đúng)</h3>');
    q.pa.forEach((p,i)=>h.push('<div class="bar" style="flex-wrap:nowrap;align-items:center"><input type="radio" name="dung" style="width:auto" data-a="q.dung" data-i="'+i+'" '+(q.dung===i?'checked':'')+'><b>'+'ABCD'[i]+'</b>'+inp('q.pa',p,'data-i="'+i+'"')+'</div>'));
  }else{
    h.push('<h3 class="s">Đáp án / thang điểm (mỗi ý 0,25–1 điểm)</h3><table><tr><th>Ý đáp án</th><th style="width:90px">Điểm</th><th style="width:60px"></th></tr>');
    q.key.forEach((k,i)=>h.push('<tr><td><textarea data-a="k.y" data-i="'+i+'" style="min-height:48px">'+esc(k.y)+'</textarea></td><td>'+inp('k.d',fmt(k.d),'data-i="'+i+'"')+'</td><td><button class="btn s d" data-c="delKey" data-i="'+i+'">Xóa</button></td></tr>'));
    const sum=q.key.reduce((s,k)=>s+num(k.d),0);
    h.push('</table><div class="bar"><button class="btn" data-c="addKey">+ Thêm ý</button><span class="small">Tổng các ý: <b>'+fmt(sum)+'</b> / '+fmt(q.diem)+' điểm</span></div>');
    if(q.dang==='TH')h.push('<h3 class="s">Điều kiện, thiết bị, thời gian/số lần, yêu cầu an toàn</h3><textarea data-a="q.ghiChu">'+esc(q.ghiChu)+'</textarea>');
  }
  h.push('<h3 class="s">Căn cứ / tài liệu tham khảo</h3>'+inp('q.canCu',q.canCu,'placeholder="Giáo trình, chương/mục, trang"'));
  h.push('<h3 class="s">Tự kiểm tra và thẩm định</h3>');
  r.e.forEach(m=>h.push('<div class="note b">'+esc(m)+'</div>'));r.w.forEach(m=>h.push('<div class="note w">'+esc(m)+'</div>'));
  if(!r.e.length&&!r.w.length)h.push('<div class="note g">Không phát hiện lỗi tự động.</div>');
  h.push('<div class="chk">'+TCS.map(([k,l])=>'<label><input type="checkbox" data-a="q.tc" data-v="'+k+'" '+(q.tc[k]?'checked':'')+'> <b>'+k+'</b> '+l+'</label>').join('')+'</div>');
  h.push('<div class="bar" style="align-items:center"><span>Trạng thái:</span>'+sel('q.st',STATUS,q.st)+'<span class="small">“Đạt” chỉ chọn được khi không có lỗi và đạt đủ 8 tiêu chí (NHCH-06).</span></div>');
  h.push('<div class="bar"><button class="btn" data-c="dupQ">Nhân bản</button><button class="btn d" data-c="delQ">Loại khỏi ngân hàng</button></div><div class="small">Mã câu của câu đã loại không được tái sử dụng.</div>');
  return h.join('');
}
function vCheck(c){
  const h=['<h2>Tự kiểm tra theo quy định</h2>'];
  const live=c.questions.filter(q=>q.st!=='Loại');const ok=live.filter(q=>q.st==='Đạt');
  h.push('<div class="cards"><div class="stat"><b>'+live.length+'</b><span>câu đã soạn (không tính câu loại)</span></div><div class="stat"><b>'+ok.length+'</b><span>câu Đạt sau thẩm định</span></div><div class="stat"><b>'+live.filter(q=>q.st==='Cần sửa').length+'</b><span>câu cần sửa</span></div><div class="stat"><b>'+live.filter(q=>q.st==='Nháp').length+'</b><span>câu nháp chưa thẩm định</span></div></div>');
  h.push('<h3 class="s">1. Quy mô tối thiểu</h3><table><tr><th>Hình thức</th><th>Tối thiểu ('+c.tc+' TC)</th><th>Đã soạn</th><th>Đạt</th><th>Kết quả</th></tr>');
  c.hinhThuc.forEach(t=>{const m=minFor(c,t);const a=live.filter(q=>q.dang===t).length,b=ok.filter(q=>q.dang===t).length;h.push('<tr><td>'+TYPES[t]+'</td><td>'+m+'</td><td>'+a+'</td><td>'+b+'</td><td><span class="tag '+(b>=m?'t-ok':a>=m?'t-warn':'t-bad')+'">'+(b>=m?'Đủ':a>=m?'Đủ số soạn, chưa đủ câu Đạt':'Thiếu '+(m-a))+'</span></td></tr>')});
  h.push('</table>');
  const cv=coverage(c);
  h.push('<h3 class="s">2. Độ bao phủ (câu Đạt so với ma trận)</h3>');
  if(!cv.total.T)h.push('<div class="note w">Chưa có ma trận (tab 2) nên chưa tính được độ bao phủ.</div>');
  else{
    const P=pct(cv.total.G,cv.total.T);
    h.push('<div class="note '+(P>=100?'g':P>=90?'w':'b')+'">Độ bao phủ tổng thể: <b>'+P+'%</b> ('+cv.total.G+'/'+cv.total.T+'). '+(P>=100?'Đủ số lượng theo thiết kế.':P>=90?'Bổ sung số câu còn thiếu.':'Chưa đạt: ưu tiên bổ sung và xem lại phân bố.')+'</div>');
    [['Theo CLO',cv.clo],['Theo nội dung',cv.nd],['Theo thang đo/mức độ',cv.muc]].forEach(([n,d])=>{if(!d.T)return;h.push('<table style="margin-bottom:10px"><tr><th>'+n+'</th><th>Cần</th><th>Đạt</th><th>Độ bao phủ</th></tr>'+d.items.map(i=>{const p=pct(Math.min(i.g,i.t),i.t);return '<tr><td>'+esc(i.k)+'</td><td>'+i.t+'</td><td>'+i.g+'</td><td><span class="tag '+covTag(p)+'">'+p+'%</span></td></tr>'}).join('')+'</table>')});
  }
  h.push('<h3 class="s">3. Câu cần xử lý</h3>');
  let n=0;live.forEach(q=>{const r=checkQ(c,q);if(r.e.length||r.w.length||q.st==='Nháp'&&r.tcOk===false){n++;h.push('<div class="q" data-c="goQ" data-id="'+q.id+'"><div class="h"><b class="mono">'+esc(q.ma)+'</b><span class="tag '+stTag(q.st)+'">'+q.st+'</span></div>'+r.e.map(m=>'<div class="small" style="color:#b91c1c">• '+esc(m)+'</div>').join('')+r.w.map(m=>'<div class="small" style="color:#b45309">• '+esc(m)+'</div>').join('')+'</div>')}});
  if(!n)h.push('<div class="note g">Không có câu nào cần xử lý.</div>');
  return h.join('');
}
/* ---------- tổ hợp đề ---------- */
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function pool(c,f){return c.questions.filter(q=>q.st!=='Loại'&&(!c.de.chiDat||q.st==='Đạt')&&f(q))}
function genExam(c){
  const msgs=[];const ex={tl:[],tn:[],msgs};
  if(c.hinhThuc.includes('TL')||pool(c,q=>q.dang==='TL').length){
    let tot=0;
    c.de.tl.forEach(g=>{tot+=num(g.diem);const p=pool(c,q=>q.dang==='TL'&&q.nhom==g.nhom&&Math.abs(num(q.diem)-num(g.diem))<0.001);
      if(!p.length)msgs.push('Nhóm '+g.nhom+': chưa có câu '+(c.de.chiDat?'Đạt ':'')+'điểm '+fmt(g.diem)+'.');else ex.tl.push({g,q:shuffle(p)[0]})});
    if(Math.abs(tot-10)>0.001)msgs.push('Tổng điểm cơ cấu đề là '+fmt(tot)+', cần bằng 10.');
    if(c.de.tl.some(g=>num(g.diem)>6))msgs.push('Có câu vượt 60% tổng điểm.');
  }
  if(pool(c,q=>q.dang==='TN').length||c.hinhThuc.includes('TN')){
    const p=pool(c,q=>q.dang==='TN');const n=+c.de.tnSo;
    if(p.length<n)msgs.push('Trắc nghiệm: chỉ có '+p.length+' câu, cần '+n+'.');
    else{const by={};shuffle(p).forEach(q=>{(by[q.clo]=by[q.clo]||[]).push(q)});const pick=[];let k=0;const ks=Object.keys(by);while(pick.length<n){const cl=ks[k%ks.length];if(by[cl].length)pick.push(by[cl].shift());k++;if(k>n*ks.length+50)break}ex.tn=shuffle(pick)}
    if(Math.abs(n*num(c.de.tnDiem)-10)>0.001)msgs.push('Trắc nghiệm: '+n+' × '+fmt(c.de.tnDiem)+' = '+fmt(n*num(c.de.tnDiem))+' điểm (thường là 10).');
  }
  return ex;
}
function examHtml(c,ex){
  const h=[];
  ex.msgs.forEach(m=>h.push('<div class="note w">'+esc(m)+'</div>'));
  if(ex.tl.length){h.push('<div class="exam"><b>Đề tự luận ('+c.thoiGian+' phút)</b>');ex.tl.forEach((x,i)=>h.push('<h4>Câu '+(i+1)+' ('+fmt(x.g.diem)+' điểm) <span class="small mono">'+esc(x.q.ma)+'</span></h4><div>'+esc(x.q.cauHoi).replace(/\n/g,'<br>')+'</div>'));h.push('</div>')}
  if(ex.tn.length)h.push('<div class="exam"><b>Đề trắc nghiệm ('+ex.tn.length+' câu)</b>'+ex.tn.slice(0,5).map((q,i)=>'<div style="margin-top:8px"><b>Câu '+(i+1)+'.</b> '+esc(q.cauHoi)+'</div>').join('')+(ex.tn.length>5?'<div class="small">… và '+(ex.tn.length-5)+' câu nữa (xem trong file Word).</div>':'')+'</div>');
  return h.join('');
}
function vExam(c){
  const h=['<h2>Tổ hợp đề thi ngẫu nhiên</h2><div class="note">Rút câu từ ngân hàng theo cơ cấu đề. Mặc định chỉ lấy các câu đã được thẩm định “Đạt”.</div>'];
  h.push('<h3 class="s">Cơ cấu đề tự luận</h3><table><tr><th>Nhóm</th><th>Điểm mỗi câu</th></tr>');
  c.de.tl.forEach((g,i)=>h.push('<tr><td>Nhóm '+g.nhom+'</td><td>'+inp('de.diem',fmt(g.diem),'data-i="'+i+'"')+'</td></tr>'));
  h.push('</table><div class="small">Tổng phải bằng 10; mỗi câu không quá 60% tổng điểm; các câu trong cùng nhóm cùng điểm.</div>');
  h.push('<h3 class="s">Cơ cấu đề trắc nghiệm</h3><div class="row">'+field('Số câu',inp('de.tnSo',c.de.tnSo))+field('Điểm mỗi câu',inp('de.tnDiem',fmt(c.de.tnDiem)))+'</div>');
  h.push('<div class="chk" style="margin-top:8px"><label><input type="checkbox" data-a="de.chiDat" '+(c.de.chiDat?'checked':'')+'> Chỉ lấy câu đã “Đạt”</label></div>');
  h.push('<div class="bar"><button class="btn p" data-c="genExam">Tạo đề ngẫu nhiên</button>'+(ui.exam?'<button class="btn" data-c="dlExam">Tải đề + đáp án (Word)</button>':'')+'</div>');
  if(ui.exam)h.push(examHtml(c,ui.exam));
  return h.join('');
}
function vOut(c){
  return '<h2>Xuất file Word</h2><div class="note">File theo đúng trình bày quy định: A4, Times New Roman 13, căn đều, lề trên/dưới 2 cm, trái 3 cm, phải 2 cm; số trang dạng 1/3; chữ “Hết” ở cuối. Tên file: [Tên học phần]_[Mã HP]_[Phiên bản]_[năm].</div><h3 class="s">Tùy chọn xuất file</h3><div class="row">'+field('Cỡ chữ',sel('o.size',[[26,'13 pt (theo quy định)'],[28,'14 pt']],OPTS.size))+'</div><div class="chk" style="margin:8px 0"><label><input type="checkbox" data-a="out.dat" '+(ui.onlyOk?'checked':'')+'> Chỉ xuất câu đã “Đạt”</label><label><input type="checkbox" data-a="o.answers" '+(OPTS.answers?'checked':'')+'> Kèm đáp án/thang điểm trong ngân hàng câu hỏi</label><label><input type="checkbox" data-a="o.header" '+(OPTS.header?'checked':'')+'> Ghi “TÀI LIỆU TỐI MẬT” ở đầu trang</label></div><div class="bar"><button class="btn p" data-c="dlBank">Ngân hàng câu hỏi + đáp án</button><button class="btn" data-c="dlMatrix">Ma trận NHCH-03</button></div><div class="small">Đề tổ hợp ngẫu nhiên được tải ở tab 5. Mỗi file đều ghi dấu “TÀI LIỆU TỐI MẬT” ở đầu trang.</div>';
}
/* ---------- sự kiện ---------- */
const clicks={
 tab(el){ui.tab=el.dataset.id;render()},
 sel(el){db.sel=el.dataset.id;ui.qid=null;ui.exam=null;save();render()},
 addCourse(){const c=newCourse();db.courses.push(c);db.sel=c.id;ui.tab='info';save();render()},
 delCourse(){if(confirm('Xóa học phần này cùng toàn bộ câu hỏi? Nên sao lưu trước.')){db.courses=db.courses.filter(x=>x.id!==db.sel);db.sel=db.courses[0]?db.courses[0].id:null;save();render()}},
 addClo(){const c=course();c.clos.push({id:'CLO'+(c.clos.length+1),nd:'',w:''});save();render()},
 delClo(el){const c=course();c.clos.splice(+el.dataset.i,1);save();render()},
 addNd(){course().noiDung.push('');save();render()},
 delNd(el){course().noiDung.splice(+el.dataset.i,1);save();render()},
 addMx(){const c=course();c.matrix.push({clo:c.clos[0].id,nd:'',th:'B',muc:'B2',so:1});save();render()},
 delMx(el){course().matrix.splice(+el.dataset.i,1);save();render()},
 autoMx(){const c=course();const N=Math.max(...c.hinhThuc.map(t=>minFor(c,t)),20);
   const ws=c.clos.map(o=>num(o.w)||100/c.clos.length);const sw=ws.reduce((a,b)=>a+b,0);
   const raw=ws.map(w=>w/sw*N);const fl=raw.map(Math.floor);let left=N-fl.reduce((a,b)=>a+b,0);
   raw.map((r,i)=>[r-fl[i],i]).sort((a,b)=>b[0]-a[0]).forEach(([,i])=>{if(left>0){fl[i]++;left--}});
   if(c.matrix.length&&!confirm('Thay ma trận hiện có bằng bản gợi ý (tổng '+N+' câu)?'))return;
   c.matrix=[];c.clos.forEach((o,i)=>{const n=fl[i];const a=Math.round(n*0.4),b=Math.round(n*0.4),d=n-a-b;[['B2',a],['B3',b],['B4',d]].forEach(([m,s])=>{if(s>0)c.matrix.push({clo:o.id,nd:'',th:'B',muc:m,so:s})})});
   save();render()},
 addQ(el){const c=course();const q=newQ(c,el.dataset.t);c.questions.unshift(q);ui.qid=q.id;save();render()},
 openQ(el){ui.qid=el.dataset.id;render()},
 goQ(el){ui.qid=el.dataset.id;ui.tab='qs';render()},
 addKey(){const q=curQ();q.key.push({y:'',d:0.5});save();render()},
 delKey(el){const q=curQ();q.key.splice(+el.dataset.i,1);save();render()},
 dupQ(){const c=course();const q=curQ();const aa=cloNum(q.clo);const k=q.dang+'-'+aa;c.counters[k]=(c.counters[k]||0)+1;const n=JSON.parse(JSON.stringify(q));n.id=uid();n.ma=q.dang+'-'+(c.ma||'HP')+'-'+aa+'-'+pad(c.counters[k]);n.st='Nháp';n.tc={};c.questions.unshift(n);ui.qid=n.id;save();render()},
 delQ(){const q=curQ();if(confirm('Loại câu '+q.ma+' khỏi ngân hàng? Mã câu sẽ không được dùng lại.')){q.st='Loại';save();render()}},
 genExam(){ui.exam=genExam(course());render()},
 dlExam(){dlExam(course(),ui.exam)},dlBank(){dlBank(course())},dlMatrix(){dlMatrix(course())},
 backup(){const b=new Blob([JSON.stringify(db,null,1)],{type:'application/json'});dl(b,'NHCH_sao-luu_'+new Date().toISOString().slice(0,10)+'.json')},
 demo(){const c=demoCourse();db.courses.push(c);db.sel=c.id;ui.tab='check';save();render()}
};
const saveOpts=()=>{try{localStorage.setItem('nhch_opts',JSON.stringify(OPTS))}catch(e){}};
const curQ=()=>course().questions.find(q=>q.id===ui.qid);
const acts={
 'c.ten':(c,el)=>c.ten=el.value.trim(),'c.ma':(c,el)=>c.ma=el.value.trim(),'c.tc':(c,el)=>c.tc=+el.value,'c.nganh':(c,el)=>c.nganh=el.value,'c.khoaHoc':(c,el)=>c.khoaHoc=el.value,'c.namHoc':(c,el)=>c.namHoc=el.value,'c.hocKy':(c,el)=>c.hocKy=el.value,'c.giangVien':(c,el)=>c.giangVien=el.value,'c.phienBan':(c,el)=>c.phienBan=el.value,'c.nam':(c,el)=>c.nam=el.value,'c.thoiGian':(c,el)=>c.thoiGian=+el.value||60,
 'c.ht':(c,el)=>{const v=el.dataset.v;c.hinhThuc=el.checked?[...new Set(c.hinhThuc.concat(v))]:c.hinhThuc.filter(x=>x!==v)},
 'clo.id':(c,el)=>c.clos[+el.dataset.i].id=el.value.trim(),'clo.nd':(c,el)=>c.clos[+el.dataset.i].nd=el.value,'clo.w':(c,el)=>c.clos[+el.dataset.i].w=el.value,
 'nd.ten':(c,el)=>c.noiDung[+el.dataset.i]=el.value,
 'mx.clo':(c,el)=>c.matrix[+el.dataset.i].clo=el.value,'mx.nd':(c,el)=>c.matrix[+el.dataset.i].nd=el.value,'mx.th':(c,el)=>{const r=c.matrix[+el.dataset.i];r.th=el.value;r.muc=SCALE[el.value][Math.min(1,SCALE[el.value].length-1)]},'mx.muc':(c,el)=>c.matrix[+el.dataset.i].muc=el.value,'mx.so':(c,el)=>c.matrix[+el.dataset.i].so=Math.max(0,parseInt(el.value)||0),
 'f.dang':(c,el)=>ui.f.dang=el.value,'f.clo':(c,el)=>ui.f.clo=el.value,'f.st':(c,el)=>ui.f.st=el.value,'f.q':(c,el)=>ui.f.q=el.value,
 'q.clo':(c,el)=>curQ().clo=el.value,'q.cloPhu':(c,el)=>curQ().cloPhu=el.value,'q.noiDung':(c,el)=>curQ().noiDung=el.value,'q.muc':(c,el)=>curQ().muc=el.value,'q.kho':(c,el)=>curQ().kho=el.value,'q.diem':(c,el)=>curQ().diem=num(el.value),'q.nhom':(c,el)=>curQ().nhom=+el.value,'q.cauHoi':(c,el)=>curQ().cauHoi=el.value,'q.canCu':(c,el)=>curQ().canCu=el.value,'q.ghiChu':(c,el)=>curQ().ghiChu=el.value,
 'q.pa':(c,el)=>curQ().pa[+el.dataset.i]=el.value,'q.dung':(c,el)=>curQ().dung=+el.dataset.i,
 'k.y':(c,el)=>curQ().key[+el.dataset.i].y=el.value,'k.d':(c,el)=>curQ().key[+el.dataset.i].d=num(el.value),
 'q.tc':(c,el)=>{curQ().tc[el.dataset.v]=el.checked},
 'q.st':(c,el)=>{const q=curQ();if(el.value==='Đạt'){const r=checkQ(c,q);if(r.e.length||!r.tcOk){alert('Chưa thể chọn “Đạt”: '+(r.e.length?r.e[0]:'cần đánh dấu đủ 8 tiêu chí TC1–TC8.'));return}}q.st=el.value},
 'de.diem':(c,el)=>c.de.tl[+el.dataset.i].diem=num(el.value),'de.tnSo':(c,el)=>c.de.tnSo=parseInt(el.value)||40,'de.tnDiem':(c,el)=>c.de.tnDiem=num(el.value),'de.chiDat':(c,el)=>c.de.chiDat=el.checked,
 'out.dat':(c,el)=>ui.onlyOk=el.checked,
 'o.size':(c,el)=>{OPTS.size=+el.value;saveOpts()},'o.answers':(c,el)=>{OPTS.answers=el.checked;saveOpts()},'o.header':(c,el)=>{OPTS.header=el.checked;saveOpts()},
 'restore':(c,el)=>{const f=el.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d||!Array.isArray(d.courses))throw new Error('Không đúng định dạng');d.courses.forEach(x=>{const i=db.courses.findIndex(y=>y.id===x.id);if(i>=0){if(confirm('Học phần “'+x.ten+'” đã có. Ghi đè bằng bản trong file?'))db.courses[i]=x}else db.courses.push(x)});db.sel=db.sel||(db.courses[0]&&db.courses[0].id);save();render()}catch(e){alert('Không đọc được file sao lưu: '+e.message)}};r.readAsText(f)}
};
document.addEventListener('click',e=>{const el=e.target.closest('[data-c]');if(!el||!clicks[el.dataset.c])return;clicks[el.dataset.c](el)});
document.addEventListener('change',e=>{const el=e.target,a=el.dataset.a;if(!a||!acts[a])return;const before=JSON.stringify(db);acts[a](course(),el);save();
  if(a==='restore')return;
  if(/^(q\.(st|clo|muc|diem|dung|tc|cauHoi|pa|noiDung|kho|nhom|cloPhu)|k\.|f\.|mx\.|c\.(tc|ht|ten|ma)|clo\.|nd\.)/.test(a)||a==='de.chiDat')render()});
/* ---------- tải file ---------- */
function dl(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function fileName(c,suffix){return ((c.ten||'Hoc phan')+'_'+(c.ma||'MaHP')+'_'+(c.phienBan||'V1')+'_'+(c.nam||new Date().getFullYear())+(suffix||'')+'.docx').replace(/[\\/:*?"<>|]/g,'-')}
const W=()=>docx;
const P=(t,o)=>{o=o||{};const D=W();const runs=Array.isArray(t)?t:[{text:t,bold:o.bold,italics:o.italics}];return new D.Paragraph({alignment:o.align||D.AlignmentType.JUSTIFIED,spacing:{after:o.after==null?80:o.after,before:o.before||0},keepNext:o.keepNext,pageBreakBefore:o.pb,children:runs.map(r=>new D.TextRun({text:r.text,bold:r.bold,italics:r.italics,size:o.size||OPTS.size,font:'Times New Roman'}))})};
const lines=(t,o)=>String(t==null?'':t).split('\n').map(x=>P(x,o));
function cell(content,w,o){const D=W();o=o||{};return new D.TableCell({width:{size:w,type:D.WidthType.DXA},shading:o.fill?{type:D.ShadingType.CLEAR,fill:o.fill,color:'auto'}:undefined,margins:{top:50,bottom:50,left:90,right:90},columnSpan:o.span,children:Array.isArray(content)?content:lines(content,{bold:o.bold,align:o.align,after:40})})}
function table(widths,rows){const D=W();return new D.Table({width:{size:widths.reduce((a,b)=>a+b,0),type:D.WidthType.DXA},columnWidths:widths,rows:rows.map(r=>new D.TableRow({cantSplit:true,children:r}))})}
function docOf(children){const D=W();return new D.Document({styles:{default:{document:{run:{font:'Times New Roman',size:OPTS.size}}}},sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1134,bottom:1134,left:1701,right:1134}}},headers:OPTS.header?{default:new D.Header({children:[new D.Paragraph({alignment:D.AlignmentType.RIGHT,children:[new D.TextRun({text:'TÀI LIỆU TỐI MẬT',bold:true,size:20,font:'Times New Roman'})]})]})}:undefined,footers:{default:new D.Footer({children:[new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.TextRun({children:[D.PageNumber.CURRENT,'/',D.PageNumber.TOTAL_PAGES],size:22,font:'Times New Roman'})]})]})},children}]})}
async function save2(doc,name){const b=await docx.Packer.toBlob(doc);dl(b,name)}
const WW=9071;
function infoTable(c){const rows=[['Tên học phần',c.ten],['Mã học phần',c.ma],['Số tín chỉ',c.tc],['Ngành / CTĐT',c.nganh],['Khóa',c.khoaHoc],['Năm học – học kỳ',[c.namHoc,c.hocKy&&('học kỳ '+c.hocKy)].filter(Boolean).join(', ')],['Hình thức thi',c.hinhThuc.map(t=>TYPES[t]).join(', ')],['Phiên bản',c.phienBan],['Giảng viên biên soạn',c.giangVien]];return table([2800,WW-2800],rows.map(r=>[cell(r[0],2800,{bold:true,fill:'F1F4FB'}),cell(String(r[1]||''),WW-2800)]))}
function title(t,sub){return[P('TRƯỜNG ĐẠI HỌC TDTT BẮC NINH',{bold:true,align:W().AlignmentType.CENTER,after:0}),P(t,{bold:true,align:W().AlignmentType.CENTER,before:120,after:60,size:30})].concat(sub?[P(sub,{align:W().AlignmentType.CENTER,after:160})]:[])}
async function dlBank(c){
  const qs=c.questions.filter(q=>q.st!=='Loại'&&(!ui.onlyOk||q.st==='Đạt'));
  if(!qs.length){alert('Chưa có câu hỏi để xuất.');return}
  const D=W();const ch=[].concat(title('NGÂN HÀNG CÂU HỎI THI KẾT THÚC HỌC PHẦN'),[infoTable(c),P('1. Danh mục câu hỏi',{bold:true,before:200,keepNext:true})]);
  const w=[750,2300,1100,900,950,800,2271];
  ch.push(table(w,[['STT','Mã câu','Dạng','CLO','Mức độ','Điểm','Trạng thái'].map((t,i)=>cell(t,w[i],{bold:true,fill:'F1F4FB',align:D.AlignmentType.CENTER}))].concat(qs.map((q,i)=>[String(i+1),q.ma,TYPES[q.dang],q.clo,q.muc,fmt(q.diem),q.st].map((t,j)=>cell(t,w[j],{align:j===0||j>=3?D.AlignmentType.CENTER:D.AlignmentType.LEFT}))))));
  ch.push(P('2. Nội dung câu hỏi, đáp án và thang điểm',{bold:true,before:240,keepNext:true,pb:true}));
  qs.forEach((q,i)=>{
    const L=2400,R=WW-L;const rows=[];const add=(a,b)=>rows.push([cell(a,L,{bold:true,fill:'F1F4FB'}),typeof b==='string'?cell(b,R):cell(b,R)]);
    add('Mã câu',q.ma);add('Dạng câu',TYPES[q.dang]);add('CLO (chính / phụ)',q.clo+(q.cloPhu?' / '+q.cloPhu:''));add('Nội dung/chủ đề',q.noiDung);add('Thang đo/mức độ',q.muc);add('Mức khó dự kiến',q.kho);add('Điểm',fmt(q.diem));
    const qc=lines(q.cauHoi,{after:40});if(q.dang==='TN')q.pa.forEach((p,k)=>qc.push(P('ABCD'[k]+'. '+p,{after:20})));add('Câu hỏi / yêu cầu',qc);
    if(!OPTS.answers){}
    else if(q.dang==='TN')add('Đáp án đúng','ABCD'[q.dung]);
    else{const k=q.key.filter(x=>x.y.trim());add('Đáp án / thang điểm',k.map((x,j)=>P((j+1)+'. '+x.y+' ('+fmt(x.d)+' điểm)',{after:40})));if(q.ghiChu)add('Điều kiện, thiết bị, an toàn',q.ghiChu)}
    add('Căn cứ / tài liệu',q.canCu||'');add('Trạng thái thẩm định',q.st);
    ch.push(P('Câu '+(i+1),{bold:true,before:200,keepNext:true}));ch.push(table([L,R],rows));
  });
  ch.push(P('Hết',{bold:true,align:D.AlignmentType.CENTER,before:240}));
  await save2(docOf(ch),fileName(c));
}
async function dlMatrix(c){
  const D=W();if(!c.matrix.length){alert('Chưa có ma trận.');return}
  const ch=[].concat(title('MA TRẬN NGÂN HÀNG CÂU HỎI (NHCH-03)'),[infoTable(c),P('Phân bổ câu hỏi theo CLO, nội dung và mức độ',{bold:true,before:200,keepNext:true})]);
  const w=[600,1500,3300,1300,1200,1171];const tot=c.matrix.reduce((s,r)=>s+(+r.so||0),0);
  ch.push(table(w,[['STT','CLO','Nội dung','Thang đo','Mức độ','Số câu'].map((t,i)=>cell(t,w[i],{bold:true,fill:'F1F4FB',align:D.AlignmentType.CENTER}))].concat(c.matrix.map((r,i)=>[String(i+1),r.clo,r.nd||'—',r.th||r.muc[0],r.muc,String(r.so)].map((t,j)=>cell(t,w[j],{align:j===2?D.AlignmentType.LEFT:D.AlignmentType.CENTER}))),[[cell('Tổng',w[0]+w[1]+w[2]+w[3]+w[4],{bold:true,span:5,align:D.AlignmentType.RIGHT}),cell(String(tot),w[5],{bold:true,align:D.AlignmentType.CENTER})]])));
  ch.push(P('Chuẩn đầu ra học phần',{bold:true,before:200,keepNext:true}));
  const w2=[1200,5671,1100,1100];ch.push(table(w2,[['CLO','Nội dung','Trọng số','Số câu'].map((t,i)=>cell(t,w2[i],{bold:true,fill:'F1F4FB',align:D.AlignmentType.CENTER}))].concat(c.clos.map(o=>[o.id,o.nd,fmt(num(o.w))+'%',String(c.matrix.filter(r=>r.clo===o.id).reduce((s,r)=>s+(+r.so||0),0))].map((t,j)=>cell(t,w2[j],{align:j===1?D.AlignmentType.LEFT:D.AlignmentType.CENTER}))))));
  ch.push(P('Hết',{bold:true,align:D.AlignmentType.CENTER,before:240}));
  await save2(docOf(ch),fileName(c,'_NHCH-03 Ma tran'));
}
async function dlExam(c,ex){
  const D=W();const ch=[];
  ch.push(table([4200,WW-4200],[[cell([P('TRƯỜNG ĐẠI HỌC TDTT BẮC NINH',{bold:true,align:D.AlignmentType.CENTER,after:0}),P('BỘ MÔN LÝ LUẬN TDTT',{align:D.AlignmentType.CENTER,after:0})],4200),cell([P('ĐỀ THI KẾT THÚC HỌC PHẦN',{bold:true,align:D.AlignmentType.CENTER,after:0}),P('Học phần: '+c.ten,{align:D.AlignmentType.CENTER,after:0}),P('Thời gian: '+c.thoiGian+' phút',{align:D.AlignmentType.CENTER,after:0})],WW-4200)]]));
  if(ex.tl.length){ex.tl.forEach((x,i)=>{ch.push(P('Câu '+(i+1)+' ('+fmt(x.g.diem)+' điểm): ',{bold:true,before:160,after:40,keepNext:true}));lines(x.q.cauHoi).forEach(p=>ch.push(p))})}
  if(ex.tn.length){ch.push(P('PHẦN TRẮC NGHIỆM ('+ex.tn.length+' câu × '+fmt(c.de.tnDiem)+' điểm)',{bold:true,before:200}));ex.tn.forEach((q,i)=>{ch.push(P('Câu '+(i+1)+'. '+q.cauHoi,{before:60,after:20,keepNext:true}));q.pa.forEach((p,k)=>ch.push(P('ABCD'[k]+'. '+p,{after:10})))})}
  ch.push(P('Hết',{bold:true,align:D.AlignmentType.CENTER,before:200}));
  ch.push(P('ĐÁP ÁN VÀ THANG ĐIỂM',{bold:true,align:D.AlignmentType.CENTER,pb:true,after:120,size:28}));
  ex.tl.forEach((x,i)=>{ch.push(P('Câu '+(i+1)+' ('+fmt(x.g.diem)+' điểm) – '+x.q.ma,{bold:true,before:120,keepNext:true}));const w=[700,WW-700-1100,1100];ch.push(table(w,[['Ý','Nội dung','Điểm'].map((t,j)=>cell(t,w[j],{bold:true,fill:'F1F4FB',align:D.AlignmentType.CENTER}))].concat(x.q.key.filter(k=>k.y.trim()).map((k,j)=>[cell(String(j+1),w[0],{align:D.AlignmentType.CENTER}),cell(k.y,w[1]),cell(fmt(k.d),w[2],{align:D.AlignmentType.CENTER})]))))});
  if(ex.tn.length){ch.push(P('Đáp án trắc nghiệm',{bold:true,before:200,keepNext:true}));const cols=10;const w=Array(cols).fill(Math.floor(WW/cols));const rows=[];for(let i=0;i<ex.tn.length;i+=cols){const seg=ex.tn.slice(i,i+cols);rows.push(seg.map((q,j)=>cell((i+j+1)+'-'+'ABCD'[q.dung],w[j],{align:D.AlignmentType.CENTER})).concat(Array(cols-seg.length).fill(0).map((_,j)=>cell('',w[0]))))}ch.push(table(w,rows))}
  ch.push(P('Hết',{bold:true,align:D.AlignmentType.CENTER,before:200}));
  await save2(docOf(ch),fileName(c,'_De thi'));
}
/* ---------- học phần mẫu ---------- */
function demoCourse(){
  const c=newCourse();c.ten='Học phần mẫu (xóa khi dùng thật)';c.ma='MAU001';c.tc=2;c.hinhThuc=['TL'];c.namHoc='2026 – 2027';c.hocKy='1';c.giangVien='';
  c.clos=[{id:'CLO1',nd:'Trình bày được khái niệm, bản chất của đối tượng nghiên cứu',w:30},{id:'CLO2',nd:'Phân tích được các nguyên tắc cơ bản',w:30},{id:'CLO3',nd:'Vận dụng được vào tình huống thực tiễn',w:40}];
  c.noiDung=['Chương 1','Chương 2','Chương 3'];
  c.matrix=[{clo:'CLO1',nd:'Chương 1',th:'B',muc:'B2',so:6},{clo:'CLO2',nd:'Chương 2',th:'B',muc:'B3',so:6},{clo:'CLO3',nd:'Chương 3',th:'B',muc:'B4',so:8}];
  const mk=(clo,nd,muc,nhom,diem,txt)=>{const q=newQ(c,'TL');q.clo=clo;q.noiDung=nd;q.muc=muc;q.nhom=nhom;q.diem=diem;q.cauHoi=txt;q.key=[{y:'Ý 1 của đáp án mẫu',d:diem/2},{y:'Ý 2 của đáp án mẫu',d:diem/2}];q.canCu='Giáo trình, chương 1';c.questions.push(q);return q};
  const a=mk('CLO1','Chương 1','B2',1,3,'Trình bày khái niệm X và nêu các đặc điểm cơ bản (câu mẫu số 1).');TCS.forEach(([k])=>a.tc[k]=true);a.st='Đạt';
  mk('CLO2','Chương 2','B3',2,3,'Giải thích mối quan hệ giữa hai yếu tố Y và Z (câu mẫu số 2).');
  mk('CLO3','Chương 3','B4',3,4,'Phân tích một tình huống và đề xuất cách vận dụng nguyên tắc phù hợp (câu mẫu số 3).');
  return c;
}
