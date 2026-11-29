import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, AuthRequest } from './src/server/auth.ts';
import {
  allocatePaymentAcrossBills,
  calculateBillTotals,
  computeCustomerLedgerSummary,
} from './src/server/finance.ts';
import { dispatchWhatsAppMessage, getWhatsAppStatus } from './src/server/whatsapp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again shortly.' },
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'udhaarbook-api' });
  });

  app.get('/api/whatsapp/status', requireAuth, (_req: AuthRequest, res) => {
    res.json(getWhatsAppStatus());
  });

  app.post('/api/whatsapp/send', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body;
      if (!body || !body.recipientPhone || !body.customerName || !body.shopName || !body.messageType) {
        res.status(400).json({ error: 'Missing required WhatsApp notification fields.' });
        return;
      }
      const result = await dispatchWhatsAppMessage(body);
      res.json(result);
    } catch (error) {
      console.error('WhatsApp send route error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to process WhatsApp notification.',
      });
    }
  });

  app.post('/api/ledger/calculate-bill', requireAuth, (req: AuthRequest, res) => {
    try {
      const result = calculateBillTotals(req.body);
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Invalid bill calculation input.',
      });
    }
  });

  app.post('/api/ledger/allocate-payment', requireAuth, (req: AuthRequest, res) => {
    try {
      const result = allocatePaymentAcrossBills(req.body);
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Invalid payment allocation input.',
      });
    }
  });

  app.post('/api/ledger/customer-summary', requireAuth, (req: AuthRequest, res) => {
    try {
      const result = computeCustomerLedgerSummary(req.body);
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Invalid customer summary input.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UdhaarBook server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start UdhaarBook server:', err);
  process.exit(1);
});
