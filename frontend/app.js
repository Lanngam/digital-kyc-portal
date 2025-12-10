const steps = [
  'select-document',
  'scan-document',
  'upload-document',
  'upload-photo',
  'upload-selfie',
  'kyc-validation',
  'final-approval',
];

let sessionId = null;
let currentStep = steps[0];
const attempts = {};

const el = (id) => document.getElementById(id);
const toast = el('toast');

const showToast = (msg, type = 'info') => {
  toast.textContent = msg;
  toast.className = `toast ${type === 'error' ? 'error' : 'ok'}`;
};

const formatStep = (id) => id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const updateProgress = () => {
  const idx = steps.indexOf(currentStep);
  const pct = ((idx + 1) / steps.length) * 100;
  el('progress-bar').style.width = `${pct}%`;
  el('current-step').textContent = formatStep(currentStep);
  el('next-step').textContent = steps[idx + 1] ? formatStep(steps[idx + 1]) : 'Complete';
  el('attempts').textContent =
    Object.entries(attempts)
      .map(([k, v]) => `${formatStep(k)}: ${v}/${3}`)
      .join(' | ') || '0/3';

  document.querySelectorAll('[data-step]').forEach((card) => {
    if (card.dataset.step === currentStep) card.classList.remove('hidden');
    else card.classList.add('hidden');
  });
};

const startSession = async () => {
  const res = await fetch('/api/session', { method: 'POST' });
  const data = await res.json();
  sessionId = data.sessionId;
  currentStep = data.step;
  Object.keys(attempts).forEach((k) => delete attempts[k]);
  attempts[currentStep] = 0;
  el('final-status').textContent = 'Pending...';
  showToast('New session created. Let’s begin.', 'ok');
  updateProgress();
};

const handleSelect = async (evt) => {
  evt.preventDefault();
  const form = evt.target;
  const payload = {
    sessionId,
    addressProof: form.addressProof.value,
    identityProof: form.identityProof.value,
    passportExpiry: form.passportExpiry.value,
  };
  const res = await fetch('/api/select-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  attempts['select-document'] = (attempts['select-document'] || 0) + 1;
  if (!res.ok) return showToast(data.error || 'Selection failed', 'error');
  currentStep = data.next;
  showToast('Documents selected. Moving on.', 'ok');
  updateProgress();
};

const handleScan = async (evt) => {
  evt.preventDefault();
  const form = evt.target;
  const payload = {
    sessionId,
    docType: form.docType.value,
    qualityScore: form.qualityScore.value,
  };
  const res = await fetch('/api/scan-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  attempts['scan-document'] = (attempts['scan-document'] || 0) + 1;
  if (!res.ok) return showToast(data.error || 'Scan failed', 'error');
  currentStep = data.next;
  showToast(`Scan passed. Quality ${data.qualityScore}`, 'ok');
  updateProgress();
};

const formDataWithSession = (form) => {
  const fd = new FormData(form);
  fd.append('sessionId', sessionId);
  return fd;
};

const uploadHandler = (endpoint, stepKey, successMsg) => async (evt) => {
  evt.preventDefault();
  const form = evt.target;
  const fd = formDataWithSession(form);
  const res = await fetch(endpoint, { method: 'POST', body: fd });
  const data = await res.json();
  attempts[stepKey] = (attempts[stepKey] || 0) + 1;
  if (!res.ok) return showToast(data.error || 'Upload failed', 'error');
  currentStep = data.next;
  showToast(successMsg, 'ok');
  updateProgress();
};

const handleValidate = async (evt) => {
  evt.preventDefault();
  const res = await fetch('/api/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId }),
  });
  const data = await res.json();
  attempts['kyc-validation'] = (attempts['kyc-validation'] || 0) + 1;
  if (!res.ok) {
    showToast(data.reasons ? data.reasons.join(', ') : 'Validation failed', 'error');
    el('final-status').textContent = `Rejected: ${data.reasons ? data.reasons.join('; ') : 'Issues found'}`;
    currentStep = 'kyc-validation';
    updateProgress();
    return;
  }
  currentStep = data.next;
  el('final-status').textContent = 'KYC Approved. Your account is ready.';
  showToast('Approved!', 'ok');
  updateProgress();
};

const bindForms = () => {
  el('select-form').addEventListener('submit', handleSelect);
  el('scan-form').addEventListener('submit', handleScan);
  el('upload-doc-form').addEventListener('submit', uploadHandler('/api/upload-document', 'upload-document', 'Document uploaded.'));
  el('photo-form').addEventListener('submit', uploadHandler('/api/upload-photo', 'upload-photo', 'Photo uploaded.'));
  el('selfie-form').addEventListener('submit', uploadHandler('/api/upload-selfie', 'upload-selfie', 'Selfie uploaded.'));
  el('validate-form').addEventListener('submit', handleValidate);
  el('restart').addEventListener('click', (e) => {
    e.preventDefault();
    startSession();
  });
  el('new-session').addEventListener('click', (e) => {
    e.preventDefault();
    startSession();
  });
};

window.addEventListener('DOMContentLoaded', async () => {
  bindForms();
  await startSession();
});

