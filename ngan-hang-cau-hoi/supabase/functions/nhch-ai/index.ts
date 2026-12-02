// Supabase Edge Function: nhch-ai — sinh BẢN NHÁP câu hỏi từ đoạn tài liệu giảng viên cung cấp.
// Bí mật cần đặt: ANTHROPIC_API_KEY (bắt buộc), ANTHROPIC_MODEL (tùy chọn, mặc định claude-sonnet-5-5).
// Chỉ người dùng đã đăng nhập, đã được duyệt và thuộc học phần (theo RLS) mới gọi được.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const MUC: Record<string, string> = {
  B1: 'Nhớ — động từ: nêu, liệt kê, kể tên, trình bày khái niệm',
  B2: 'Hiểu — động từ: giải thích, mô tả, so sánh, tóm tắt, cho ví dụ',
  B3: 'Vận dụng — động từ: vận dụng, tính, lập, áp dụng vào tình huống cụ thể',
  B4: 'Phân tích — động từ: phân tích, phân biệt, so sánh mối quan hệ, tìm nguyên nhân',
  B5: 'Đánh giá — động từ: đánh giá, nhận xét, lựa chọn và biện luận',
  B6: 'Sáng tạo — động từ: xây dựng, thiết kế, đề xuất kế hoạch/giải pháp',
  D1: 'Kỹ năng: bắt chước', D2: 'Kỹ năng: thao tác theo hướng dẫn', D3: 'Kỹ năng: thực hiện chính xác',
  D4: 'Kỹ năng: phối hợp, thực hiện liên hoàn', D5: 'Kỹ năng: thành thạo, tự động hóa',
  K1: 'Thái độ: tiếp nhận', K2: 'Thái độ: đáp ứng', K3: 'Thái độ: đánh giá giá trị', K4: 'Thái độ: tổ chức giá trị', K5: 'Thái độ: nội tâm hóa',
};
const DANG: Record<string, string> = { TN: 'trắc nghiệm', TL: 'tự luận', VD: 'vấn đáp' };

export function clean(p: any) {
  const dang = String(p.dang || '');
  if (!DANG[dang]) throw new Error('Dạng câu hỏi chưa hỗ trợ (chỉ TN, TL, VD).');
  const n = Math.max(1, Math.min(10, parseInt(p.n) || 1));
  const source = String(p.source || '').slice(0, 40000);
  if (source.trim().length < 200) throw new Error('Đoạn tài liệu quá ngắn (cần ít nhất ~200 ký tự).');
  const diem = dang === 'TN' ? 0.25 : Math.max(0.25, Math.min(6, Number(p.diem) || 1));
  return {
    dang, n, source, diem,
    muc: MUC[p.muc] ? String(p.muc) : 'B2',
    tenHP: String(p.tenHP || '').slice(0, 200),
    clo: String(p.clo || '').slice(0, 400),
    noiDung: String(p.noiDung || '').slice(0, 300),
  };
}

export function buildPrompt(q: ReturnType<typeof clean>) {
  const system = `Bạn là trợ lý biên soạn ngân hàng câu hỏi thi đại học chuyên ngành Thể dục thể thao (Trường ĐH TDTT Bắc Ninh), văn phong khoa học, tiếng Việt chuẩn mực.
Nguyên tắc bắt buộc:
- CHỈ dùng thông tin có trong TÀI LIỆU được cung cấp; không bịa số liệu, tên tác giả, trích dẫn. Nếu không chắc, ghi "[cần kiểm tra]" trong trường canCu.
- Mỗi câu phải đúng mức độ nhận thức yêu cầu (động từ phù hợp) và đúng chuẩn đầu ra học phần (CLO) đã nêu.
- Các câu trong cùng một lần sinh không được trùng ý nhau.
- Trắc nghiệm: đúng 4 phương án, chỉ 1 đáp án đúng, phương án nhiễu hợp lý, độ dài tương đương, không gợi ý, KHÔNG dùng "tất cả các đáp án trên/đều đúng/đều sai"; dung là chỉ số 0–3 của đáp án đúng, đặt ngẫu nhiên.
- Tự luận/vấn đáp: đáp án chia thành các ý; mỗi ý có điểm từ 0,25 đến 1; tổng điểm các ý đúng bằng điểm của câu.
- canCu: nêu mục/chương/phần của tài liệu làm căn cứ (không bịa số trang).`;
  const user = `Học phần: ${q.tenHP}
Chuẩn đầu ra (CLO): ${q.clo}
Nội dung/chủ đề: ${q.noiDung}
Mức độ yêu cầu: ${q.muc} — ${MUC[q.muc]}
Dạng câu: ${DANG[q.dang]}; số câu cần sinh: ${q.n}; điểm mỗi câu: ${q.diem}

TÀI LIỆU:
"""
${q.source}
"""

Hãy soạn ${q.n} câu hỏi ${DANG[q.dang]} và ghi bằng công cụ ghi_cau_hoi.`;
  const item: any = {
    type: 'object',
    properties: {
      cauHoi: { type: 'string', description: 'Nội dung câu hỏi/yêu cầu' },
      kho: { type: 'string', enum: ['Dễ', 'Trung bình', 'Khó'] },
      canCu: { type: 'string' },
      key: {
        type: 'array', description: 'Các ý đáp án và điểm (tự luận/vấn đáp). Với trắc nghiệm có thể để 1 ý giải thích ngắn.',
        items: { type: 'object', properties: { y: { type: 'string' }, d: { type: 'number' } }, required: ['y', 'd'] },
      },
    },
    required: ['cauHoi', 'kho', 'canCu', 'key'],
  };
  if (q.dang === 'TN') {
    item.properties.pa = { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 };
    item.properties.dung = { type: 'integer', minimum: 0, maximum: 3 };
    item.required.push('pa', 'dung');
  }
  const tools = [{
    name: 'ghi_cau_hoi', description: 'Ghi danh sách câu hỏi đã soạn',
    input_schema: { type: 'object', properties: { questions: { type: 'array', items: item } }, required: ['questions'] },
  }];
  return { system, user, tools };
}

export function normalize(q: ReturnType<typeof clean>, raw: any[]) {
  return (raw || []).slice(0, q.n).map((r) => {
    const o: any = { cauHoi: String(r.cauHoi || '').trim(), kho: ['Dễ', 'Trung bình', 'Khó'].includes(r.kho) ? r.kho : 'Trung bình', canCu: String(r.canCu || '').trim() };
    if (q.dang === 'TN') {
      const pa = (r.pa || []).map((x: any) => String(x).trim()).slice(0, 4);
      while (pa.length < 4) pa.push('');
      o.pa = pa; o.dung = Math.max(0, Math.min(3, parseInt(r.dung) || 0)); o.key = [];
    } else {
      o.key = (r.key || []).map((k: any) => ({ y: String(k.y || '').trim(), d: Math.round((Number(k.d) || 0) * 100) / 100 })).filter((k: any) => k.y);
    }
    return o;
  }).filter((o) => o.cauHoi);
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const key = (globalThis as any).Deno?.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'Máy chủ chưa cấu hình ANTHROPIC_API_KEY.' }, 500);
    const auth = req.headers.get('Authorization') || '';
    if (!auth) return json({ error: 'Chưa đăng nhập.' }, 401);
    const body = await req.json();
    const { createClient } = await import('npm:@supabase/supabase-js@2');
    const env = (globalThis as any).Deno.env;
    const sb = createClient(env.get('SUPABASE_URL'), env.get('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return json({ error: 'Phiên đăng nhập không hợp lệ.' }, 401);
    // kiểm tra quyền theo RLS: người dùng phải thấy được học phần và (với giảng viên) học phần đang cho phép chỉnh sửa
    const { data: course } = await sb.from('courses').select('id,status').eq('id', body.course_id).maybeSingle();
    if (!course) return json({ error: 'Không có quyền với học phần này.' }, 403);
    const { data: prof } = await sb.from('profiles').select('role,approved').eq('id', u.user.id).single();
    if (!prof?.approved) return json({ error: 'Tài khoản chưa được duyệt.' }, 403);
    if (prof.role === 'giangvien' && !['Đang biên soạn', 'Cần chỉnh sửa'].includes(course.status)) return json({ error: 'Học phần đang khóa chỉnh sửa.' }, 403);

    const q = clean(body);
    const { system, user, tools } = buildPrompt(q);
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.get('ANTHROPIC_MODEL') || 'claude-sonnet-5-5', max_tokens: 8000, system,
        tools, tool_choice: { type: 'tool', name: 'ghi_cau_hoi' },
        messages: [{ role: 'user', content: user }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return json({ error: 'Dịch vụ AI báo lỗi: ' + (j?.error?.message || r.status) }, 502);
    const tu = (j.content || []).find((b: any) => b.type === 'tool_use');
    if (!tu) return json({ error: 'AI không trả về câu hỏi hợp lệ, hãy thử lại.' }, 502);
    return json({ questions: normalize(q, tu.input?.questions), usage: j.usage || null });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 400);
  }
}

if ((globalThis as any).Deno) (globalThis as any).Deno.serve(handle);
