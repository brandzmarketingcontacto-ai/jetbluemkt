import { checkPassword, createAdminSession } from '@/lib/auth'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { password?: string }
  if (!body.password || !checkPassword(body.password)) {
    await new Promise((r) => setTimeout(r, 600))
    return Response.json({ error: 'Contraseña incorrecta' }, { status: 401 })
  }
  await createAdminSession()
  return Response.json({ ok: true })
}
