import { Router } from 'express';
import { z } from 'zod';
import { getPublicMediaAssetBinary } from '../services/storage/publicMediaStorage.ts';

export const mediaRouter = Router();

const uuidSchema = z.string().uuid();

mediaRouter.get('/:id', async (req, res, next) => {
  try {
    const parsedId = uuidSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }

    const asset = await getPublicMediaAssetBinary(parsedId.data);
    if (!asset) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }

    if (!asset.buffer && asset.publicUrl.startsWith('https://')) {
      res.redirect(302, asset.publicUrl);
      return;
    }

    if (!asset.buffer) {
      res.status(404).json({ error: 'Media binary unavailable.' });
      return;
    }

    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(asset.buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(asset.buffer);
  } catch (err) {
    next(err);
  }
});
