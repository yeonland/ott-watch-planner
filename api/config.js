// 브라우저가 Supabase에 접속할 때 쓰는 공개 설정을 Vercel 환경 변수에서 내려준다
// 공개(publishable/anon) 키는 브라우저에 보여도 되는 키이고, 기록은 Supabase의 행 수준 보안(RLS)으로 본인 것만 읽고 쓴다
// service_role(비밀) 키는 절대 여기에 넣지 않는다
module.exports = (req, res) => {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({ error: 'cloud storage not configured' });
  }
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=3600');
  return res.status(200).json({ supabaseUrl, supabaseKey });
};
