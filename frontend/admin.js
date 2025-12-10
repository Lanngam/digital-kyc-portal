const tbody = document.getElementById('session-body');

const statusPill = (status) => {
  const cls =
    status === 'approved'
      ? 'status-approved'
      : status === 'rejected'
      ? 'status-rejected'
      : 'status-pending';
  return `<span class="status-pill ${cls}">${status}</span>`;
};

const attemptsText = (attempts) =>
  Object.entries(attempts || {})
    .map(([k, v]) => `${k.replace(/-/g, ' ')}: ${v}/3`)
    .join('<br>');

const render = (sessions) => {
  tbody.innerHTML = sessions
    .map(
      (s) => `<tr>
        <td>${s.id}</td>
        <td>${s.step}</td>
        <td>${statusPill(s.validation.status)}</td>
        <td>${attemptsText(s.attempts)}</td>
        <td>${[s.addressProof, s.identityProof].filter(Boolean).join(' / ') || '-'}</td>
        <td class="actions">
          <button data-id="${s.id}" data-status="approved">Approve</button>
          <button data-id="${s.id}" data-status="rejected">Reject</button>
        </td>
      </tr>`,
    )
    .join('');
};

const fetchSessions = async () => {
  const res = await fetch('/api/admin/sessions');
  const data = await res.json();
  render(data.sessions || []);
};

const updateStatus = async (id, status) => {
  await fetch(`/api/admin/session/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, reasons: [`${status} via admin`] }),
  });
  fetchSessions();
};

tbody.addEventListener('click', (e) => {
  if (e.target.tagName === 'BUTTON' && e.target.dataset.id) {
    updateStatus(e.target.dataset.id, e.target.dataset.status);
  }
});

document.getElementById('refresh').addEventListener('click', fetchSessions);
window.addEventListener('DOMContentLoaded', fetchSessions);

