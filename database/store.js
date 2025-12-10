const { nanoid } = require('nanoid');

const MAX_ATTEMPTS = 3;
const ADDRESS_PROOFS = ['aadhar', 'passport', 'voter_id'];
const ID_PROOFS = ['pan', 'aadhar', 'passport'];
const steps = [
  'select-document',
  'scan-document',
  'upload-document',
  'upload-photo',
  'upload-selfie',
  'kyc-validation',
  'final-approval',
];

const sessions = new Map();

const nextStep = (current) => {
  const idx = steps.indexOf(current);
  if (idx === -1 || idx === steps.length - 1) return current;
  return steps[idx + 1];
};

const createSession = () => {
  const id = nanoid(12);
  const session = {
    id,
    step: 'select-document',
    createdAt: Date.now(),
    attempts: {},
    data: {
      requiredDocs: ['pan', 'aadhar'],
      addressProof: null,
      identityProof: null,
      passportExpiry: null,
      docQuality: null,
      docUploaded: false,
      photoUploaded: false,
      selfieUploaded: false,
      validation: { status: 'pending', reasons: [] },
    },
  };
  sessions.set(id, session);
  return session;
};

const ensureSession = (id) => {
  const session = sessions.get(id);
  if (!session) {
    const err = new Error('Session not found');
    err.status = 404;
    throw err;
  }
  return session;
};

const trackAttempt = (session, step) => {
  session.attempts[step] = (session.attempts[step] || 0) + 1;
  if (session.attempts[step] > MAX_ATTEMPTS) {
    const err = new Error('Maximum attempts reached');
    err.status = 400;
    err.code = 'MAX_ATTEMPTS';
    throw err;
  }
};

const listSessions = () =>
  Array.from(sessions.values()).map((s) => ({
    id: s.id,
    step: s.step,
    createdAt: s.createdAt,
    attempts: s.attempts,
    validation: s.data.validation,
    addressProof: s.data.addressProof,
    identityProof: s.data.identityProof,
  }));

module.exports = {
  MAX_ATTEMPTS,
  ADDRESS_PROOFS,
  ID_PROOFS,
  steps,
  nextStep,
  createSession,
  ensureSession,
  trackAttempt,
  listSessions,
};

