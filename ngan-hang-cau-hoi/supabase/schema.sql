-- NHCH 2026 — cơ sở dữ liệu & phân quyền (Supabase). Chạy toàn bộ file này trong SQL Editor.
-- Vai trò: admin (quản trị) | giangvien (biên soạn) | truongbm (trưởng bộ môn / thẩm định)
-- Người đăng ký ĐẦU TIÊN tự động là admin; những người sau phải được admin duyệt.

create table if not exists public.profiles(
  id uuid primary key references auth.users on delete cascade,
  email text, full_name text default '', bo_mon text default '',
  role text not null default 'giangvien' check (role in ('admin','giangvien','truongbm')),
  approved boolean not null default false,
  created_at timestamptz default now());

create table if not exists public.courses(
  id uuid primary key default gen_random_uuid(),
  ten text default '', ma text default '',
  status text not null default 'Đang biên soạn'
    check (status in ('Đang biên soạn','Chờ thẩm định','Cần chỉnh sửa','Đã thẩm định','Đã nghiệm thu')),
  data jsonb not null default '{}',
  created_by uuid, updated_by uuid,
  updated_at timestamptz not null default now());

create table if not exists public.course_members(
  course_id uuid references public.courses on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key(course_id,user_id));

create table if not exists public.documents(
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses on delete cascade,
  name text, kind text, path text, size bigint,
  uploaded_by uuid default auth.uid(),
  created_at timestamptz default now());

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.course_members enable row level security;
alter table public.documents enable row level security;

-- hàm trợ giúp (security definer để không bị đệ quy RLS)
create or replace function public.my_role() returns text language sql stable security definer set search_path=public as
$$ select role from public.profiles where id=auth.uid() and approved $$;

create or replace function public.is_member(cid uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.course_members m join public.profiles p on p.id=m.user_id
   where m.course_id=cid and m.user_id=auth.uid() and p.approved) $$;

-- tạo hồ sơ khi có người đăng ký
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare first_user boolean;
begin
  select not exists(select 1 from public.profiles) into first_user;
  insert into public.profiles(id,email,full_name,bo_mon,role,approved)
  values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',''),coalesce(new.raw_user_meta_data->>'bo_mon',''),
         case when first_user then 'admin' else 'giangvien' end, first_user);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- quy tắc quy trình học phần
create or replace function public.courses_guard() returns trigger language plpgsql security definer set search_path=public as $$
declare r text := public.my_role();
begin
  if tg_op='INSERT' then
    new.created_by:=auth.uid(); new.updated_by:=auth.uid(); new.updated_at:=now(); return new;
  end if;
  if r is null then raise exception 'Không có quyền'; end if;
  if r='giangvien' then
    if old.status not in ('Đang biên soạn','Cần chỉnh sửa') then
      raise exception 'Học phần đang khóa (trạng thái: %)', old.status; end if;
    if new.status<>old.status and new.status not in ('Đang biên soạn','Chờ thẩm định') then
      raise exception 'Giảng viên chỉ được gửi học phần đi thẩm định'; end if;
  elsif r='truongbm' then
    if old.status='Đã nghiệm thu' then raise exception 'Học phần đã nghiệm thu'; end if;
  end if;
  new.updated_at:=now(); new.updated_by:=auth.uid();
  return new;
end $$;
drop trigger if exists courses_guard_trg on public.courses;
create trigger courses_guard_trg before insert or update on public.courses for each row execute function public.courses_guard();

-- người tạo học phần tự động là thành viên của học phần đó
create or replace function public.courses_creator_member() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.course_members(course_id,user_id) values(new.id,auth.uid()) on conflict do nothing;
  return new;
end $$;
drop trigger if exists courses_creator_member_trg on public.courses;
create trigger courses_creator_member_trg after insert on public.courses for each row execute function public.courses_creator_member();

-- chính sách truy cập
drop policy if exists p_sel on public.profiles; drop policy if exists p_upd on public.profiles;
create policy p_sel on public.profiles for select to authenticated using (id=auth.uid() or public.my_role() in ('admin','truongbm'));
create policy p_upd on public.profiles for update to authenticated using (public.my_role()='admin') with check (public.my_role()='admin');

drop policy if exists c_sel on public.courses; drop policy if exists c_ins on public.courses;
drop policy if exists c_upd on public.courses; drop policy if exists c_del on public.courses;
create policy c_sel on public.courses for select to authenticated using (public.my_role() in ('admin','truongbm') or public.is_member(id) or (created_by=auth.uid() and public.my_role() is not null));
create policy c_ins on public.courses for insert to authenticated with check (public.my_role() is not null);
create policy c_upd on public.courses for update to authenticated using (public.my_role() in ('admin','truongbm') or public.is_member(id));
create policy c_del on public.courses for delete to authenticated using (public.my_role()='admin' or (created_by=auth.uid() and status='Đang biên soạn' and public.my_role() is not null));

drop policy if exists m_sel on public.course_members; drop policy if exists m_all on public.course_members;
create policy m_sel on public.course_members for select to authenticated using (public.my_role() in ('admin','truongbm') or user_id=auth.uid());
create policy m_all on public.course_members for all to authenticated using (public.my_role()='admin') with check (public.my_role()='admin');

drop policy if exists d_sel on public.documents; drop policy if exists d_ins on public.documents; drop policy if exists d_del on public.documents;
create policy d_sel on public.documents for select to authenticated using (public.my_role() in ('admin','truongbm') or public.is_member(course_id));
create policy d_ins on public.documents for insert to authenticated with check (public.my_role()='admin' or public.is_member(course_id));
create policy d_del on public.documents for delete to authenticated using (public.my_role()='admin' or uploaded_by=auth.uid());

-- kho lưu tài liệu (riêng tư, tối đa 20 MB/file)
insert into storage.buckets(id,name,public,file_size_limit) values('tai-lieu','tai-lieu',false,20971520) on conflict (id) do nothing;
drop policy if exists s_sel on storage.objects; drop policy if exists s_ins on storage.objects; drop policy if exists s_del on storage.objects;
create policy s_sel on storage.objects for select to authenticated using (bucket_id='tai-lieu' and (public.my_role() in ('admin','truongbm') or public.is_member(((storage.foldername(name))[1])::uuid)));
create policy s_ins on storage.objects for insert to authenticated with check (bucket_id='tai-lieu' and (public.my_role()='admin' or public.is_member(((storage.foldername(name))[1])::uuid)));
create policy s_del on storage.objects for delete to authenticated using (bucket_id='tai-lieu' and (public.my_role()='admin' or owner=auth.uid()));
