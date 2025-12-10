const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { nanoid } = require('nanoid');

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

/**
 * In-memory store for demo purposes.
 * A production system would use persistent storage and secure secrets.
 */
const sessions = new Map();

const MAX_ATTEMPTS = 3;
const ADDRESS_PROOFS = ['aadhar', 'passport', 'voter_id'];
const ID_PROOFS = ['pan', 'aadhar', 'passport'];

const initialSteps = [
  'select-document',
  'scan-document',
  'upload-document',
  'upload-photo',
  'upload-selfie',
  'kyc-validation',
  'final-approval',
];

const nextStep = (current) => {
  const idx = initialSteps.indexOf(current);
  if (idx === -1 || idx === initialSteps.length - 1) return current;
  return initialSteps[idx + 1];
};

const ensureSession = (sessionId) => {
  const session = sessions.get(sessionId);
  if (!session) {
    const err = new Error('Session not found');
    err.status = 404;
    throw err;
  }
  return session;
};

const incrementAttempt = (session, step) => {
  session.attempts[step] = (session.attempts[step] || 0) + 1;
  if (session.attempts[step] > MAX_ATTEMPTS) {
    const err = new Error('Maximum attempts reached');
    err.status = 400;
    err.code = 'MAX_ATTEMPTS';
    throw err;
  }
};

app.post('/api/session', (req, res) => {
  const sessionId = nanoid(12);
  const now = Date.now();
  const session = {
    id: sessionId,
    createdAt: now,
    step: 'select-document',
    attempts: {},
    data: {
      requiredDocs: ['pan', 'aadhar'], // mandatory for digital accounts
      addressProof: null,
      identityProof: null,
      passportExpiry: null,
      docQuality: null,
      docUploaded: false,
      photoUploaded: false,
      selfieUploaded: false,
      validation: { status: 'pending', reasons: [] },
      dedupeChecked: false,
    },
  };
  sessions.set(sessionId, session);
  res.json({
    sessionId,
    step: session.step,
    requiredDocs: session.data.requiredDocs,
    message: 'KYC session created',
  });
});

app.post('/api/select-document', (req, res) => {
  const { sessionId, addressProof, identityProof, passportExpiry } = req.body;
  const session = ensureSession(sessionId);
  incrementAttempt(session, 'select-document');

  if (!ADDRESS_PROOFS.includes(addressProof) || !ID_PROOFS.includes(identityProof)) {
    return res.status(400).json({ error: 'Invalid document selection', code: 'TYPE_MISMATCH' });
  }

  // PAN + Aadhar mandatory for digital accounts
  const mandatory = ['pan', 'aadhar'];
  if (!mandatory.every((doc) => [addressProof, identityProof].includes(doc))) {
    return res.status(400).json({ error: 'PAN + Aadhar required for digital account', code: 'MANDATORY_MISSING' });
  }

  // Passport validity check if passport chosen
  if (addressProof === 'passport' || identityProof === 'passport') {
    if (!passportExpiry) {
      return res.status(400).json({ error: 'Passport expiry required', code: 'EXPIRY_REQUIRED' });
    }
    const expiry = new Date(passportExpiry);
    const minValid = new Date();
    minValid.setMonth(minValid.getMonth() + 6);
    if (expiry < minValid) {
      return res.status(400).json({ error: 'Passport must be valid for 6+ months', code: 'DOC_EXPIRED' });
    }
    session.data.passportExpiry = passportExpiry;
  }

  session.data.addressProof = addressProof;
  session.data.identityProof = identityProof;
  session.step = nextStep(session.step);
  res.json({ status: 'ok', next: session.step, attemptsLeft: MAX_ATTEMPTS - (session.attempts['select-document'] || 0) });
});

app.post('/api/scan-document', (req, res) => {
  const { sessionId, docType, qualityScore } = req.body;
  const session = ensureSession(sessionId);
  incrementAttempt(session, 'scan-document');

  if (!session.data.addressProof || !session.data.identityProof) {
    return res.status(400).json({ error: 'Select documents first', code: 'ORDER_ERROR' });
  }

  if (![session.data.addressProof, session.data.identityProof].includes(docType)) {
    return res.status(400).json({ error: 'Document type mismatch', code: 'TYPE_MISMATCH' });
  }

  const quality = Number(qualityScore);
  if (Number.isNaN(quality) || quality < 0 || quality > 1) {
    return res.status(400).json({ error: 'Quality score must be between 0 and 1', code: 'BAD_REQUEST' });
  }

  if (quality < 0.6) {
    return res.status(400).json({ error: 'Document too blurry or glare detected', code: 'DOC_BLUR', attemptsLeft: MAX_ATTEMPTS - (session.attempts['scan-document'] || 0) });
  }

  session.data.docQuality = quality;
  session.step = nextStep(session.step);
  res.json({ status: 'ok', next: session.step, qualityScore: quality });
});

app.post('/api/upload-document', upload.single('file'), (req, res) => {
  const { sessionId, docType } = req.body;
  const session = ensureSession(sessionId);
  incrementAttempt(session, 'upload-document');

  if (![session.data.addressProof, session.data.identityProof].includes(docType)) {
    return res.status(400).json({ error: 'Document type mismatch', code: 'TYPE_MISMATCH' });
  }

  // In this demo we only check that a file exists.
  if (!req.file) {
    return res.status(400).json({ error: 'File required', code: 'NO_FILE' });
  }

  session.data.docUploaded = true;
  session.step = nextStep(session.step);
  res.json({ status: 'ok', next: session.step });
});

app.post('/api/upload-photo', upload.single('file'), (req, res) => {
  const { sessionId } = req.body;
  const session = ensureSession(sessionId);
  incrementAttempt(session, 'upload-photo');

  if (!req.file) {
    return res.status(400).json({ error: 'Photo required', code: 'NO_FILE' });
  }

  session.data.photoUploaded = true;
  session.step = nextStep(session.step);
  res.json({ status: 'ok', next: session.step });
});

app.post('/api/upload-selfie', upload.single('file'), (req, res) => {
  const { sessionId } = req.body;
  const session = ensureSession(sessionId);
  incrementAttempt(session, 'upload-selfie');

  if (!req.file) {
    return res.status(400).json({ error: 'Selfie required', code: 'NO_FILE' });
  }

  session.data.selfieUploaded = true;
  session.step = nextStep(session.step);
  res.json({ status: 'ok', next: session.step });
});

app.post('/api/validate', (req, res) => {
  const { sessionId } = req.body;
  const session = ensureSession(sessionId);
  incrementAttempt(session, 'kyc-validation');

  const { addressProof, identityProof, docQuality, docUploaded, photoUploaded, selfieUploaded } = session.data;

  const issues = [];
  if (!addressProof || !identityProof) issues.push('Missing document selection');
  if (!docUploaded) issues.push('Document not uploaded');
  if (docQuality === null) issues.push('Document not scanned');
  if (!photoUploaded) issues.push('Photograph not uploaded');
  if (!selfieUploaded) issues.push('Selfie not uploaded');

  // Simple dedupe: fail if session count exceeds 1 with same proofs in recent memory
  const duplicates = Array.from(sessions.values()).filter(
    (s) => s.id !== session.id && s.data.addressProof === addressProof && s.data.identityProof === identityProof,
  );
  if (duplicates.length) {
    issues.push('Possible duplicate KYC detected');
  }

  if (issues.length) {
    session.data.validation = { status: 'rejected', reasons: issues };
    session.step = 'kyc-validation';
    return res.status(400).json({ status: 'rejected', reasons: issues, code: 'VALIDATION_FAIL' });
  }

  session.data.validation = { status: 'approved', reasons: [] };
  session.step = nextStep(session.step);
  res.json({ status: 'approved', next: session.step });
});

app.get('/api/status/:sessionId', (req, res) => {
  const session = ensureSession(req.params.sessionId);
  res.json({
    step: session.step,
    attempts: session.attempts,
    validation: session.data.validation,
  });
});

app.listen(3000, () => {
  console.log('KYC web app running on http://localhost:3000');
});

