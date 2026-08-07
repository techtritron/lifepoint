"use client";
import React, { useState, useEffect, useRef } from 'react';
import { Modal } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { useReactToPrint } from 'react-to-print';
import { apiClient } from '@/lib/services/api-client';
import { PatientVisit } from '@/types/emr';
import PaymentReceipt from '@/components/manage/billing/PaymentReceipt';
import { emitClockInEvent } from '@/lib/utils/queue-events';

interface BillingClockInModalProps {
  visit: PatientVisit;
  patientInfo: {
    name: string;
    patientId: string;
  };
  onSuccess: () => void;
  show: boolean;
  onHide: () => void;
}

interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  serviceChargeId?: string;
  isManuallyAdded?: boolean;
}

interface Invoice {
  _id: string;
  invoiceNumber: string;
  items: InvoiceItem[];
  subtotal: number;
  tax: number;
  discount: number;
  grandTotal: number;
  paidAmount: number;
  balance: number;
  insuranceClaim?: {
    provider: string;
    claimAmount: number;
    status: string;
  };
}

type BillingClockInResponse = {
  partialPayment?: boolean;
  balanceRemaining?: number;
  payment?: {
    paymentNumber: string;
    amount: number;
    paymentMethod: string;
    paymentReference?: string;
    paymentDate: string | Date;
    receivedBy?: { name?: string };
  };
  invoice?: Invoice;
};

interface ServiceCharge {
  _id: string;
  serviceName: string;
  category: string;
  price: number;
  description?: string;
}

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'INSURANCE', label: 'Insurance' },
];

export default function BillingClockInModal({
  visit,
  patientInfo,
  onSuccess,
  show,
  onHide,
}: BillingClockInModalProps) {
  const [loading, setLoading] = useState(false);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [paymentData, setPaymentData] = useState<any>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  
  // Service charge states
  const [availableServiceCharges, setAvailableServiceCharges] = useState<ServiceCharge[]>([]);
  const [loadingServiceCharges, setLoadingServiceCharges] = useState(false);
  const [selectedServiceChargeId, setSelectedServiceChargeId] = useState('');
  const [serviceChargeQuantity, setServiceChargeQuantity] = useState(1);
  const [manuallyAddedItems, setManuallyAddedItems] = useState<InvoiceItem[]>([]);

  const handlePrint = useReactToPrint({
    contentRef: receiptRef,
    documentTitle: `Payment_Receipt_${paymentData?.payment?.paymentNumber || 'Receipt'}`,
  });

  useEffect(() => {
    if (show) {
      fetchOrGenerateInvoice();
      fetchServiceCharges();
      setPaymentSuccess(false);
      setPaymentData(null);
      setManuallyAddedItems([]);
    }
  }, [show, visit._id]);

  const fetchServiceCharges = async () => {
    setLoadingServiceCharges(true);
    try {
      const response = await apiClient.get<{ serviceCharges: ServiceCharge[] }>(
        '/api/service-charges?isActive=true&limit=100',
        { showErrorToast: false }
      );
      setAvailableServiceCharges(response.serviceCharges || []);
    } catch (error) {
      console.error('Failed to fetch service charges:', error);
      setAvailableServiceCharges([]);
    } finally {
      setLoadingServiceCharges(false);
    }
  };

  // Update payment amount when manually added items change
  useEffect(() => {
    if (invoice) {
      const newBalance = totals.grandTotal - invoice.paidAmount;
      setPaymentAmount(newBalance.toString());
    }
  }, [manuallyAddedItems]);

  const fetchOrGenerateInvoice = async () => {
    setLoadingInvoice(true);
    setInvoiceError(null);
    try {
      // Step 1: Check for existing invoice
      let invoiceData: Invoice | null = null;
      try {
        const checkResponse = await apiClient.get<{ invoice: Invoice | null }>(
          `/api/billing/generate-from-visit?visitId=${visit._id}`,
          { showErrorToast: false }
        );
        invoiceData = checkResponse.invoice;
      } catch (checkErr: any) {
        console.warn('Failed to check existing invoice, will try to generate:', checkErr?.message);
      }
      
      // Step 2: Generate if none found
      if (!invoiceData) {
        console.log('No existing invoice found, generating new invoice...');
        try {
          const generateResponse = await apiClient.post<{ invoice: Invoice }>(
            '/api/billing/generate-from-visit',
            { visitId: visit._id },
            { showErrorToast: false, showSuccessToast: false }
          );
          invoiceData = generateResponse.invoice;
        } catch (genErr: any) {
          console.error('Failed to generate invoice:', genErr?.message);
          const errMsg = genErr?.message || genErr?.data?.error || 'Could not generate invoice';
          throw new Error(errMsg);
        }
      }
      
      if (!invoiceData) {
        throw new Error('No invoice data returned from server. The visit may not have billable items.');
      }
      
      setInvoice(invoiceData);
      setInvoiceError(null);
      // Payment amount will be updated when manually added items change
      const balance = invoiceData.grandTotal - invoiceData.paidAmount;
      setPaymentAmount(balance.toString());
      const isInsured = Boolean((visit.patient as any)?.insurance?.insuranceId);
      if (isInsured && balance === 0) {
        setPaymentMethod('INSURANCE');
      }
    } catch (error: any) {
      console.error('Failed to fetch/generate invoice:', error);
      const errorMsg = error?.message || 'Failed to load invoice. Please try again.';
      setInvoiceError(errorMsg);
      toast.error(errorMsg);
      setInvoice(null);
    } finally {
      setLoadingInvoice(false);
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    const amount = parseFloat(paymentAmount) || 0;
    const currentBalance = invoice ? totals.grandTotal - invoice.paidAmount : 0;
    
    if (paymentAmount === '' || paymentAmount === undefined || paymentAmount === null) {
      newErrors.paymentAmount = 'Payment amount is required';
    } else if (isNaN(amount) || amount < 0) {
      newErrors.paymentAmount = 'Payment amount cannot be negative';
    } else if (currentBalance > 0 && amount <= 0) {
      newErrors.paymentAmount = 'Payment amount must be greater than 0 for outstanding balance';
    } else if (invoice && amount > currentBalance) {
      newErrors.paymentAmount = `Amount cannot exceed balance of ₦${currentBalance.toLocaleString()}`;
    }

    if (!paymentMethod) {
      newErrors.paymentMethod = 'Payment method is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    if (!invoice) {
      toast.error('Invoice not loaded. Please refresh and try again.');
      return;
    }

    setLoading(true);
    try {
      const amount = parseFloat(paymentAmount) || 0;
      const currentBalance = invoice.balance ?? totals.grandTotal - (invoice.paidAmount || 0);
      const isPartial = currentBalance > 0 && amount < currentBalance - 0.01;

      const response = await apiClient.post<BillingClockInResponse>(
        '/api/clocking/billing-clock-in',
        {
          visitId: visit._id,
          invoiceId: invoice._id,
          paymentAmount: amount,
          paymentMethod,
          notes: notes || undefined,
          additionalItems: manuallyAddedItems.length > 0 ? manuallyAddedItems : undefined,
          allowPartialHandoff: isPartial,
        },
        { showErrorToast: false, showSuccessToast: false }
      );

      emitClockInEvent(visit._id!, 'billing');
      setPaymentData(response);

      const balanceRemaining = response?.balanceRemaining ?? 0;
      if (response?.partialPayment && balanceRemaining > 0) {
        toast.info(
          `Partial payment recorded. ₦${Number(balanceRemaining).toLocaleString()} remaining — patient stays in billing queue.`
        );
        await fetchOrGenerateInvoice();
        setPaymentAmount('');
        return;
      }

      toast.success('Payment processed successfully');
      setPaymentSuccess(true);
    } catch (error: any) {
      console.error('Billing clock-in failed:', error);
      toast.error(error?.message || error?.error || 'Failed to process payment');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setPaymentAmount('');
    setPaymentMethod('CASH');
    setNotes('');
    setErrors({});
    setInvoice(null);
    setPaymentSuccess(false);
    setPaymentData(null);
    onHide();
  };

  const handleComplete = () => {
    handleClose();
    onSuccess();
  };

  const handleInputChange = (field: string, value: string) => {
    if (field === 'paymentAmount') {
      setPaymentAmount(value);
    } else if (field === 'paymentMethod') {
      setPaymentMethod(value);
    } else if (field === 'notes') {
      setNotes(value);
    }

    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const formatCurrency = (amount: number) => {
    return `₦${amount.toLocaleString()}`;
  };

  const addServiceCharge = () => {
    if (!selectedServiceChargeId) {
      toast.error('Please select a service charge');
      return;
    }

    const selectedCharge = availableServiceCharges.find(
      (charge) => charge._id === selectedServiceChargeId
    );

    if (!selectedCharge) {
      toast.error('Service charge not found');
      return;
    }

    const quantity = serviceChargeQuantity || 1;
    const total = selectedCharge.price * quantity;

    const newItem: InvoiceItem = {
      description: selectedCharge.serviceName,
      quantity,
      unitPrice: selectedCharge.price,
      total,
      serviceChargeId: selectedCharge._id,
      isManuallyAdded: true,
    };

    setManuallyAddedItems([...manuallyAddedItems, newItem]);
    setSelectedServiceChargeId('');
    setServiceChargeQuantity(1);
    toast.success('Service charge added to invoice');
  };

  const removeServiceCharge = (index: number) => {
    const updatedItems = manuallyAddedItems.filter((_, i) => i !== index);
    setManuallyAddedItems(updatedItems);
    toast.success('Service charge removed from invoice');
  };

  const calculateTotals = () => {
    if (!invoice) return { subtotal: 0, tax: 0, grandTotal: 0 };

    const manualItemsSubtotal = manuallyAddedItems.reduce(
      (sum, item) => sum + item.total,
      0
    );
    const subtotal = invoice.subtotal + manualItemsSubtotal;
    const tax = Math.round(subtotal * 0.075);
    const grandTotal = subtotal + tax - (invoice.discount || 0);

    return { subtotal, tax, grandTotal };
  };

  const totals = calculateTotals();

  return (
    <Modal show={show} onHide={handleClose} centered size="lg" dialogClassName="modal-fullscreen-sm-down">
      <Modal.Header closeButton>
        <Modal.Title>
          {paymentSuccess ? 'Payment Receipt' : 'Billing - Clock In & Process Payment'}
        </Modal.Title>
      </Modal.Header>
      {paymentSuccess && paymentData ? (
        <>
          <Modal.Body>
            <div className="alert alert-success mb-4">
              <h5 className="alert-heading">
                <i className="fa fa-check-circle me-2"></i>
                Payment Successful!
              </h5>
              <p className="mb-0">
                The payment has been processed successfully. You can now print or download the receipt.
              </p>
            </div>
            
            <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', width: '800px' }}>
              <PaymentReceipt
                ref={receiptRef}
                payment={{
                  paymentNumber: paymentData.payment.paymentNumber,
                  amount: paymentData.payment.amount,
                  paymentMethod: paymentData.payment.paymentMethod,
                  paymentReference: paymentData.payment.paymentReference,
                  paymentDate: paymentData.payment.paymentDate,
                  receivedBy: paymentData.payment.receivedBy,
                }}
                patient={{
                  patientId: patientInfo.patientId,
                  firstName: patientInfo.name.split(' ')[0],
                  lastName: patientInfo.name.split(' ').slice(1).join(' '),
                  insurance: (visit.patient as any)?.insurance,
                }}
                visit={{
                  visitNumber: visit.visitNumber,
                  visitDate: visit.visitDate,
                  diagnosis: visit.stages?.doctor?.diagnosis || '',
                }}
                invoice={{
                  invoiceNumber: paymentData.invoice.invoiceNumber,
                  items: paymentData.invoice.items,
                  subtotal: paymentData.invoice.subtotal,
                  tax: paymentData.invoice.tax,
                  discount: paymentData.invoice.discount,
                  grandTotal: paymentData.invoice.grandTotal,
                  paidAmount: paymentData.invoice.paidAmount,
                  balance: paymentData.invoice.balance,
                  insuranceClaim: paymentData.invoice.insuranceClaim,
                }}
              />
            </div>

            <div className="receipt-preview border rounded p-3 bg-light" style={{ maxHeight: '400px', overflowY: 'auto' }}>
              <PaymentReceipt
                payment={{
                  paymentNumber: paymentData.payment.paymentNumber,
                  amount: paymentData.payment.amount,
                  paymentMethod: paymentData.payment.paymentMethod,
                  paymentReference: paymentData.payment.paymentReference,
                  paymentDate: paymentData.payment.paymentDate,
                  receivedBy: paymentData.payment.receivedBy,
                }}
                patient={{
                  patientId: patientInfo.patientId,
                  firstName: patientInfo.name.split(' ')[0],
                  lastName: patientInfo.name.split(' ').slice(1).join(' '),
                  insurance: (visit.patient as any)?.insurance,
                }}
                visit={{
                  visitNumber: visit.visitNumber,
                  visitDate: visit.visitDate,
                  diagnosis: visit.stages?.doctor?.diagnosis || '',
                }}
                invoice={{
                  invoiceNumber: paymentData.invoice.invoiceNumber,
                  items: paymentData.invoice.items,
                  subtotal: paymentData.invoice.subtotal,
                  tax: paymentData.invoice.tax,
                  discount: paymentData.invoice.discount,
                  grandTotal: paymentData.invoice.grandTotal,
                  paidAmount: paymentData.invoice.paidAmount,
                  balance: paymentData.invoice.balance,
                  insuranceClaim: paymentData.invoice.insuranceClaim,
                }}
              />
            </div>
          </Modal.Body>
          <Modal.Footer className="gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handlePrint}
            >
              <i className="fa fa-print me-2"></i>
              Print Receipt
            </button>
            <button
              type="button"
              className="btn btn-success"
              onClick={handleComplete}
            >
              <i className="fa fa-check me-2"></i>
              Complete
            </button>
          </Modal.Footer>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <Modal.Body>
          <div className="mb-4">
            <h6 className="mb-3">Patient Information</h6>
            <div className="row">
              <div className="col-12 col-md-6">
                <p className="mb-2">
                  <strong>Name:</strong> {patientInfo.name}
                </p>
              </div>
              <div className="col-12 col-md-6">
                <p className="mb-2">
                  <strong>Patient ID:</strong> {patientInfo.patientId}
                </p>
              </div>
            </div>
            <div className="row">
              <div className="col-12 col-md-6">
                <p className="mb-2">
                  <strong>Visit Number:</strong> {visit.visitNumber}
                </p>
              </div>
              <div className="col-12 col-md-6">
                <p className="mb-2">
                  <strong>Visit Date:</strong>{' '}
                  {new Date(visit.visitDate).toLocaleDateString()}
                </p>
              </div>
            </div>
            {(visit.stages?.doctor?.diagnosis) && (
              <div className="row mt-2">
                <div className="col-12">
                  <p className="mb-2">
                    <strong>Diagnosis:</strong>{' '}
                    <span className="text-primary">
                      {visit.stages.doctor.diagnosis}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Insurance Status Display */}
          {(() => {
            const patient = visit.patient as any;
            const hasInsurance = patient?.insurance?.insuranceId;
            const insuranceProvider = typeof patient?.insurance?.insuranceId === 'object' 
              ? patient.insurance.insuranceId 
              : null;
            
            return (
              <div className={`mb-4 p-3 rounded ${hasInsurance ? 'bg-info bg-opacity-10 border border-info' : 'bg-warning bg-opacity-10 border border-warning'}`}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <h6 className="mb-2">
                      <i className={`ti ${hasInsurance ? 'ti-shield-check text-info' : 'ti-cash text-warning'} me-2`}></i>
                      Payment Type: <strong>{hasInsurance ? 'INSURANCE PATIENT' : 'PRIVATE PATIENT'}</strong>
                    </h6>
                    {hasInsurance && insuranceProvider && (
                      <div className="ms-4">
                        <div className="row small">
                          <div className="col-12 col-md-6">
                            <p className="mb-1">
                              <strong>Insurance Provider:</strong> {insuranceProvider.name || 'N/A'}
                            </p>
                          </div>
                          <div className="col-12 col-md-6">
                            <p className="mb-1">
                              <strong>Type:</strong> {insuranceProvider.type || 'N/A'}
                            </p>
                          </div>
                          {patient?.insurance?.policyNumber && (
                            <div className="col-12 col-md-6">
                              <p className="mb-1">
                                <strong>Policy Number:</strong> {patient.insurance.policyNumber}
                              </p>
                            </div>
                          )}
                          {insuranceProvider.coveragePercentage && (
                            <div className="col-12 col-md-6">
                              <p className="mb-1">
                                <strong>Coverage:</strong> {insuranceProvider.coveragePercentage}%
                              </p>
                            </div>
                          )}
                          {patient?.insurance?.validUntil && (
                            <div className="col-12 col-md-6">
                              <p className="mb-1">
                                <strong>Valid Until:</strong> {new Date(patient.insurance.validUntil).toLocaleDateString()}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {!hasInsurance && (
                      <p className="mb-0 ms-4 small text-muted">
                        This patient does not have insurance on file. Full payment required.
                      </p>
                    )}
                  </div>
                  <span className={`badge ${hasInsurance ? 'bg-info' : 'bg-warning'} fs-6`}>
                    {hasInsurance ? 'INSURED' : 'PRIVATE'}
                  </span>
                </div>
              </div>
            );
          })()}

          <hr />

          {loadingInvoice ? (
            <div className="text-center py-4">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading invoice...</span>
              </div>
              <p className="mt-2">Generating invoice...</p>
            </div>
          ) : invoice ? (
            <>
              <div className="mb-4">
                <h6 className="mb-3">Invoice Details</h6>
                <p className="mb-2">
                  <strong>Invoice Number:</strong> {invoice.invoiceNumber}
                </p>

                <div className="table-responsive mt-3">
                  <table className="table table-sm table-bordered">
                    <thead className="table-light">
                      <tr>
                        <th>Description</th>
                        <th className="text-end">Qty</th>
                        <th className="text-end">Unit Price</th>
                        <th className="text-end">Total</th>
                        <th className="text-center" style={{ width: '80px' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoice.items.map((item, index) => (
                        <tr key={`original-${index}`}>
                          <td>{item.description}</td>
                          <td className="text-end">{item.quantity}</td>
                          <td className="text-end">{formatCurrency(item.unitPrice)}</td>
                          <td className="text-end">{formatCurrency(item.total)}</td>
                          <td className="text-center">
                            <span className="badge bg-secondary">Auto</span>
                          </td>
                        </tr>
                      ))}
                      {manuallyAddedItems.map((item, index) => (
                        <tr key={`manual-${index}`} className="table-info">
                          <td>{item.description}</td>
                          <td className="text-end">{item.quantity}</td>
                          <td className="text-end">{formatCurrency(item.unitPrice)}</td>
                          <td className="text-end">{formatCurrency(item.total)}</td>
                          <td className="text-center">
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => removeServiceCharge(index)}
                              title="Remove"
                            >
                              <i className="ti ti-trash"></i>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={4} className="text-end">
                          <span><strong>Subtotal:</strong></span>
                        </td>
                        <td className="text-end"><span>{formatCurrency(totals.subtotal)}</span></td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="text-end">
                          <span><strong>Tax (7.5%):</strong></span>
                        </td>
                        <td className="text-end"><span>{formatCurrency(totals.tax)}</span></td>
                      </tr>
                      {invoice.discount > 0 && (
                        <tr>
                          <td colSpan={4} className="text-end">
                            <span><strong>Discount:</strong></span>
                          </td>
                          <td className="text-end text-danger">
                            <span>-{formatCurrency(invoice.discount)}</span>
                          </td>
                        </tr>
                      )}
                      <tr className="table-primary">
                        <td colSpan={4} className="text-end">
                          <span><strong>Grand Total:</strong></span>
                        </td>
                        <td className="text-end">
                          <span><strong>{formatCurrency(totals.grandTotal)}</strong></span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Add Service Charges Section */}
                <div className="mt-4 p-3 bg-light rounded">
                  <h6 className="mb-3">
                    <i className="ti ti-plus-circle me-2"></i>
                    Add Additional Service Charges
                  </h6>
                  <div className="row g-2 align-items-end">
                    <div className="col-12 col-md-6">
                      <label className="form-label small">Select Service</label>
                      {loadingServiceCharges ? (
                        <div className="form-control">
                          <span className="spinner-border spinner-border-sm me-2"></span>
                          Loading services...
                        </div>
                      ) : (
                        <select
                          className="form-select"
                          value={selectedServiceChargeId}
                          onChange={(e) => setSelectedServiceChargeId(e.target.value)}
                        >
                          <option value="">-- Select a service --</option>
                          {availableServiceCharges.map((charge) => (
                            <option key={charge._id} value={charge._id}>
                              {charge.serviceName} - {formatCurrency(charge.price)} ({charge.category})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div className="col-12 col-md-3">
                      <label className="form-label small">Quantity</label>
                      <input
                        type="number"
                        className="form-control"
                        min="1"
                        value={serviceChargeQuantity}
                        onChange={(e) => setServiceChargeQuantity(parseInt(e.target.value) || 1)}
                      />
                    </div>
                    <div className="col-12 col-md-3">
                      <button
                        type="button"
                        className="btn btn-primary w-100"
                        onClick={addServiceCharge}
                        disabled={!selectedServiceChargeId || loadingServiceCharges}
                      >
                        <i className="ti ti-plus me-1"></i>
                        Add to Invoice
                      </button>
                    </div>
                  </div>
                </div>

                {invoice.insuranceClaim && (
                  <div className="alert alert-info mt-3">
                    <h6 className="alert-heading">Insurance Claim</h6>
                    <div className="row">
                      <div className="col-12 col-md-4">
                        <small>
                          <strong>Provider:</strong> {invoice.insuranceClaim.provider}
                        </small>
                      </div>
                      <div className="col-12 col-md-4">
                        <small>
                          <strong>Claim Amount:</strong>{' '}
                          {formatCurrency(invoice.insuranceClaim.claimAmount)}
                        </small>
                      </div>
                      <div className="col-12 col-md-4">
                        <small>
                          <strong>Status:</strong>{' '}
                          <span className="badge bg-warning">
                            {invoice.insuranceClaim.status}
                          </span>
                        </small>
                      </div>
                    </div>
                  </div>
                )}

                <div className="row mt-3">
                  {invoice.paidAmount > 0 && (
                    <div className="col-12 col-md-6">
                      <div className="alert alert-success">
                        <strong>Paid Amount:</strong> {formatCurrency(invoice.paidAmount)}
                      </div>
                    </div>
                  )}
                  <div className="col-12 col-md-6">
                    <div className="alert alert-warning">
                      <strong>Outstanding Balance:</strong>{' '}
                      {formatCurrency(totals.grandTotal - invoice.paidAmount)}
                    </div>
                  </div>
                </div>
              </div>

              <hr />

              <div className="mb-3">
                <h6 className="mb-3">Payment Information</h6>
                <div className="row">
                  <div className="col-12 col-md-6">
                    <label className="form-label">
                      Payment Amount <span className="text-danger">*</span>
                    </label>
                    <input
                      type="number"
                      className={`form-control ${errors.paymentAmount ? 'is-invalid' : ''}`}
                      value={paymentAmount}
                      onChange={(e) => handleInputChange('paymentAmount', e.target.value)}
                      placeholder="Enter amount"
                      step="0.01"
                      min="0"
                    />
                    {errors.paymentAmount && (
                      <div className="invalid-feedback">{errors.paymentAmount}</div>
                    )}
                    <small className="text-muted">
                      Maximum: {formatCurrency(totals.grandTotal - invoice.paidAmount)}
                    </small>
                  </div>
                  <div className="col-12 col-md-6">
                    <label className="form-label">
                      Payment Method <span className="text-danger">*</span>
                    </label>
                    <select
                      className={`form-select ${errors.paymentMethod ? 'is-invalid' : ''}`}
                      value={paymentMethod}
                      onChange={(e) => handleInputChange('paymentMethod', e.target.value)}
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method.value} value={method.value}>
                          {method.label}
                        </option>
                      ))}
                    </select>
                    {errors.paymentMethod && (
                      <div className="invalid-feedback">{errors.paymentMethod}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label">Notes (Optional)</label>
                <textarea
                  className="form-control"
                  rows={3}
                  value={notes}
                  onChange={(e) => handleInputChange('notes', e.target.value)}
                  placeholder="Any additional notes..."
                />
              </div>
            </>
          ) : (
            <div className="alert alert-danger">
              <h6 className="alert-heading">
                <i className="fa fa-exclamation-triangle me-2"></i>
                Failed to Load Invoice
              </h6>
              <p className="mb-3">
                {invoiceError || 'Could not load or generate an invoice for this visit. This may happen if the visit has no billable items (e.g., no consultation, prescriptions, or lab tests).'}
              </p>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  onClick={fetchOrGenerateInvoice}
                  disabled={loadingInvoice}
                >
                  {loadingInvoice ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1"></span>
                      Retrying...
                    </>
                  ) : (
                    <>
                      <i className="fa fa-refresh me-1"></i>
                      Retry Loading Invoice
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={async () => {
                    if (!window.confirm('Skip billing and move patient to completed? This will close the visit without processing payment.')) return;
                    setLoading(true);
                    try {
                      await apiClient.post(
                        '/api/clocking/handoff',
                        {
                          visitId: visit._id,
                          targetStage: 'returned_to_front_desk',
                          notes: 'Billing skipped — invoice could not be generated',
                        },
                        { successMessage: 'Patient moved to front desk for clock-out', showErrorToast: true }
                      );
                      emitClockInEvent(visit._id!, 'billing');
                      handleClose();
                      onSuccess();
                    } catch (skipErr: any) {
                      console.error('Failed to skip billing:', skipErr);
                      toast.error(skipErr?.message || 'Failed to skip billing');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={loading}
                >
                  <i className="fa fa-forward me-1"></i>
                  Skip Billing &amp; Send to Front Desk
                </button>
              </div>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer className="gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || loadingInvoice || !invoice}
          >
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" />
                Processing...
              </>
            ) : totals.grandTotal - (invoice?.paidAmount || 0) <= 0 ? (
              'Clock Out & Complete Billing'
            ) : (
              'Process Payment & Clock Out'
            )}
          </button>
          </Modal.Footer>
        </form>
      )}
    </Modal>
  );
}
