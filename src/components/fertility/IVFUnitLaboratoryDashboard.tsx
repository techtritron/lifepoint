'use client';

import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/services/api-client';
import { UserRole } from '@/types/emr';

type QueueOrder = {
  _id: string;
  testName: string;
  testCode: string;
  kind: string;
  status: string;
  priority?: string;
  sentToLabAt?: string;
  patientId?: { firstName?: string; lastName?: string; patientId?: string };
  orderedBy?: { firstName?: string; lastName?: string };
};

function statusLabel(code: string) {
  const map: Record<string, string> = {
    pending: 'Pending',
    sample_collected: 'Sample collected',
    in_progress: 'Processing',
    completed: 'Completed',
    cancelled: 'Cancelled',
    draft: 'Draft',
  };
  return map[code] || code.replace(/_/g, ' ');
}

export default function IVFUnitLaboratoryDashboard() {
  const { data: session, status } = useSession();
  const role = session?.user?.role as UserRole | undefined;
  const [orders, setOrders] = useState<QueueOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{ orders: QueueOrder[] }>('/api/fertility/lab-queue', {
        showErrorToast: true,
      });
      setOrders(res.orders || []);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const canUpdate =
    role === UserRole.LAB || role === UserRole.ADMIN || role === UserRole.MANAGER;

  const updateStatus = async (id: string, next: string) => {
    await apiClient.patch(`/api/fertility/orders/${id}`, { status: next }, { showSuccessToast: true });
    await load();
  };

  if (status === 'loading') {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-success" />
      </div>
    );
  }

  return (
    <div className="card border-0 shadow-sm">
      <div className="alert alert-success border-0 mb-0 rounded-0 border-bottom py-3 small">
        <strong>IVF Unit Laboratory queue</strong> — fertility-only investigations. These orders never appear in the
        hospital&apos;s general lab queue or standard lab results workflow.
      </div>
      <div className="card-body p-0">
        {loading ? (
          <div className="p-4 text-center text-muted">
            <div className="spinner-border spinner-border-sm" />
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover mb-0 small align-middle">
              <thead className="table-light">
                <tr>
                  <th>Patient</th>
                  <th>Tests ordered</th>
                  <th>Type</th>
                  <th>Urgency</th>
                  <th>Status</th>
                  <th>Ordering clinician</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const p = o.patientId;
                  const ptName = p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() : '—';
                  const ord = o.orderedBy;
                  const dr = ord ? `${ord.firstName || ''} ${ord.lastName || ''}`.trim() : '—';
                  const pri = (o.priority || 'routine').toLowerCase();
                  return (
                    <tr key={o._id}>
                      <td>
                        <div className="fw-semibold">{ptName}</div>
                        <div className="text-muted">{p?.patientId}</div>
                      </td>
                      <td>
                        {o.testName}
                        <div className="text-muted">{o.testCode}</div>
                      </td>
                      <td className="text-capitalize">{o.kind}</td>
                      <td>
                        <span
                          className={`badge ${pri === 'stat' ? 'bg-danger' : pri === 'urgent' ? 'bg-warning text-dark' : 'bg-light text-dark border'}`}
                        >
                          {pri}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            o.status === 'completed'
                              ? 'bg-success'
                              : o.status === 'pending'
                                ? 'bg-warning text-dark'
                                : o.status === 'sample_collected'
                                  ? 'bg-info text-dark'
                                  : o.status === 'in_progress'
                                    ? 'bg-primary'
                                    : 'bg-secondary'
                          }`}
                        >
                          {statusLabel(o.status)}
                        </span>
                      </td>
                      <td>{dr}</td>
                      <td className="text-end">
                        {canUpdate ? (
                          <div className="btn-group btn-group-sm flex-wrap justify-content-end">
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              onClick={() => void updateStatus(o._id, 'sample_collected')}
                            >
                              Sample collected
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              onClick={() => void updateStatus(o._id, 'in_progress')}
                            >
                              Processing
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-success"
                              onClick={() => void updateStatus(o._id, 'completed')}
                            >
                              Completed
                            </button>
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && orders.length === 0 && (
          <p className="text-muted small p-4 mb-0">No pending investigations in the IVF Unit Laboratory queue.</p>
        )}
      </div>
    </div>
  );
}
