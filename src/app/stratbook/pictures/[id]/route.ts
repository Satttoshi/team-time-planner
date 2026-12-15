import { eq } from 'drizzle-orm';
import { db, stratPictures } from '@/lib/db';

// Serves a stored strat picture. This route sits below /stratbook (not /api),
// so src/proxy.ts applies the password gate to it like to any page.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await params;
  const pictureId = Number(id);
  if (!Number.isInteger(pictureId) || pictureId <= 0) {
    return new Response('Not found', { status: 404 });
  }

  const [picture] = await db
    .select({ mimeType: stratPictures.mimeType, data: stratPictures.data })
    .from(stratPictures)
    .where(eq(stratPictures.id, pictureId));
  if (!picture) {
    return new Response('Not found', { status: 404 });
  }

  return new Response(Buffer.from(picture.data, 'base64'), {
    headers: {
      'Content-Type': picture.mimeType,
      // a picture never changes once stored (a new upload gets a new id)
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
}
