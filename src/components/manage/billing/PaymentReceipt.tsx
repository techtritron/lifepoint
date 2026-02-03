"use client";
import React, { forwardRef } from 'react';

const printStyles = `
  @media print {
    @page {
      size: A4;
      margin: 10mm;
    }
    body {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .payment-receipt-container {
      padding: 15px !important;
      max-width: 100% !important;
      font-size: 11px !important;
    }
    .payment-receipt-container h1 {
      font-size: 18px !important;
      margin-bottom: 3px !important;
    }
    .payment-receipt-container h2 {
      font-size: 16px !important;
      margin-bottom: 6px !important;
    }
    .payment-receipt-container h3, .payment-receipt-container h4 {
      font-size: 12px !important;
      margin-bottom: 8px !important;
      padding-bottom: 4px !important;
    }
    .payment-receipt-container p {
      margin: 4px 0 !important;
      font-size: 11px !important;
    }
    .payment-receipt-container table {
      font-size: 10px !important;
    }
    .payment-receipt-container th, .payment-receipt-container td {
      padding: 6px !important;
    }
    .receipt-header {
      padding-bottom: 10px !important;
      margin-bottom: 15px !important;
    }
    .receipt-section {
      padding: 12px !important;
      margin-bottom: 12px !important;
    }
    .receipt-grid {
      gap: 15px !important;
      margin-bottom: 12px !important;
    }
    .receipt-footer {
      margin-top: 15px !important;
      padding-top: 10px !important;
    }
    .payment-amount-display {
      font-size: 14px !important;
    }
    .balance-display {
      font-size: 14px !important;
    }
  }
`;

interface PaymentReceiptProps {
  payment: {
    paymentNumber: string;
    amount: number;
    paymentMethod: string;
    paymentReference?: string;
    paymentDate: Date | string;
    receivedBy?: {
      firstName: string;
      lastName: string;
    };
  };
  patient: {
    patientId: string;
    firstName: string;
    lastName: string;
    insurance?: {
      insuranceId?: {
        name?: string;
        type?: string;
        code?: string;
        coveragePercentage?: number;
      } | string;
      policyNumber?: string;
      groupNumber?: string;
      subscriberName?: string;
      subscriberRelationship?: string;
      validFrom?: Date | string;
      validUntil?: Date | string;
    };
  };
  visit: {
    visitNumber: string;
    visitDate: Date | string;
    diagnosis?: string;
  };
  invoice: {
    invoiceNumber: string;
    items: Array<{
      description: string;
      quantity: number;
      unitPrice: number;
      total: number;
    }>;
    subtotal: number;
    tax: number;
    discount?: number;
    grandTotal: number;
    paidAmount: number;
    balance: number;
    insuranceClaim?: {
      provider: string;
      claimAmount: number;
      status: string;
    };
  };
}

const PaymentReceipt = forwardRef<HTMLDivElement, PaymentReceiptProps>(
  ({ payment, patient, visit, invoice }, ref) => {
    const formatCurrency = (amount: number) => {
      return `₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const formatDate = (date: Date | string) => {
      return new Date(date).toLocaleDateString('en-NG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    };

    const formatTime = (date: Date | string) => {
      return new Date(date).toLocaleTimeString('en-NG', {
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const isPaidInFull = invoice.balance === 0;

    return (
      <>
        <style>{printStyles}</style>
        <div ref={ref} className="payment-receipt-container" style={{ padding: '25px', backgroundColor: '#fff', maxWidth: '800px', margin: '0 auto' }}>
        <div className="receipt-header" style={{ borderBottom: '2px solid #0d6efd', paddingBottom: '12px', marginBottom: '15px' }}>
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ fontSize: '22px', color: '#0d6efd', marginBottom: '3px', fontWeight: 'bold' }}>
              Life Point Medical Centre
            </h1>
            <p style={{ fontSize: '12px', color: '#6c757d', margin: '0' }}>
              Professional Healthcare Services
            </p>
          </div>
        </div>

        <div className="receipt-section" style={{ backgroundColor: '#f8f9fa', padding: '12px', borderRadius: '6px', marginBottom: '15px', textAlign: 'center' }}>
          <h2 style={{ fontSize: '18px', color: '#198754', marginBottom: '6px', fontWeight: 'bold' }}>
            PAYMENT RECEIPT
          </h2>
          <p style={{ fontSize: '13px', color: '#495057', margin: '0' }}>
            Receipt No: <strong>{payment.paymentNumber}</strong>
          </p>
          <p style={{ fontSize: '11px', color: '#6c757d', margin: '3px 0 0 0' }}>
            {formatDate(payment.paymentDate)} at {formatTime(payment.paymentDate)}
          </p>
        </div>

        <div className="receipt-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '15px' }}>
          <div>
            <h3 style={{ fontSize: '13px', color: '#495057', marginBottom: '8px', borderBottom: '1px solid #dee2e6', paddingBottom: '4px' }}>
              Patient Information
            </h3>
            <p style={{ margin: '4px 0', fontSize: '12px' }}>
              <strong>Name:</strong> {patient.firstName} {patient.lastName}
            </p>
            <p style={{ margin: '4px 0', fontSize: '12px' }}>
              <strong>Patient ID:</strong> {patient.patientId}
            </p>
            <p style={{ margin: '4px 0', fontSize: '12px' }}>
              <strong>Patient Type:</strong>{' '}
              <span style={{ 
                color: patient.insurance?.insuranceId ? '#0d6efd' : '#fd7e14', 
                fontWeight: 'bold' 
              }}>
                {patient.insurance?.insuranceId ? 'INSURANCE' : 'PRIVATE'}
              </span>
            </p>
          </div>

          <div>
            <h3 style={{ fontSize: '13px', color: '#495057', marginBottom: '8px', borderBottom: '1px solid #dee2e6', paddingBottom: '4px' }}>
              Visit Information
            </h3>
            <p style={{ margin: '4px 0', fontSize: '12px' }}>
              <strong>Visit Number:</strong> {visit.visitNumber}
            </p>
            <p style={{ margin: '4px 0', fontSize: '12px' }}>
              <strong>Visit Date:</strong> {formatDate(visit.visitDate)}
            </p>
            {visit.diagnosis && (
              <p style={{ margin: '4px 0', fontSize: '12px' }}>
                <strong>Diagnosis:</strong>{' '}
                <span style={{ color: '#0d6efd', fontWeight: '500' }}>
                  {visit.diagnosis}
                </span>
              </p>
            )}
          </div>
        </div>

        {patient.insurance?.insuranceId && typeof patient.insurance.insuranceId === 'object' && (
          <div className="receipt-section" style={{ backgroundColor: '#e7f3ff', padding: '10px', borderRadius: '6px', marginBottom: '12px', border: '1px solid #0d6efd' }}>
            <h3 style={{ fontSize: '12px', color: '#0d6efd', marginBottom: '8px', borderBottom: '1px solid #b6d4fe', paddingBottom: '4px', fontWeight: 'bold' }}>
              Insurance Information
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <p style={{ margin: '3px 0', fontSize: '11px' }}>
                  <strong>Provider:</strong> {patient.insurance.insuranceId.name || 'N/A'}
                </p>
                <p style={{ margin: '3px 0', fontSize: '11px' }}>
                  <strong>Type:</strong> {patient.insurance.insuranceId.type || 'N/A'}
                </p>
                {patient.insurance.insuranceId.coveragePercentage !== undefined && (
                  <p style={{ margin: '3px 0', fontSize: '11px' }}>
                    <strong>Coverage:</strong> {patient.insurance.insuranceId.coveragePercentage}%
                  </p>
                )}
              </div>
              <div>
                {patient.insurance.policyNumber && (
                  <p style={{ margin: '3px 0', fontSize: '11px' }}>
                    <strong>Policy:</strong> {patient.insurance.policyNumber}
                  </p>
                )}
                {patient.insurance.validUntil && (
                  <p style={{ margin: '3px 0', fontSize: '11px' }}>
                    <strong>Valid Until:</strong> {formatDate(patient.insurance.validUntil)}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div style={{ marginBottom: '12px' }}>
          <h3 style={{ fontSize: '13px', color: '#495057', marginBottom: '8px', borderBottom: '1px solid #dee2e6', paddingBottom: '4px' }}>
            Invoice Summary - {invoice.invoiceNumber}
          </h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8f9fa' }}>
                <th style={{ padding: '6px', textAlign: 'left', borderBottom: '1px solid #dee2e6' }}>Description</th>
                <th style={{ padding: '6px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>Qty</th>
                <th style={{ padding: '6px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>Unit Price</th>
                <th style={{ padding: '6px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, index) => (
                <tr key={index}>
                  <td style={{ padding: '5px', borderBottom: '1px solid #dee2e6' }}>{item.description}</td>
                  <td style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>{item.quantity}</td>
                  <td style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>{formatCurrency(item.unitPrice)}</td>
                  <td style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>{formatCurrency(item.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>
                  <strong>Subtotal:</strong>
                </td>
                <td style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>
                  {formatCurrency(invoice.subtotal)}
                </td>
              </tr>
              <tr>
                <td colSpan={3} style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>
                  <strong>Tax (7.5%):</strong>
                </td>
                <td style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6' }}>
                  {formatCurrency(invoice.tax)}
                </td>
              </tr>
              {invoice.discount !== undefined && invoice.discount > 0 ? (
                <tr>
                  <td colSpan={3} style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6', color: '#dc3545' }}>
                    <strong>Discount:</strong>
                  </td>
                  <td style={{ padding: '5px', textAlign: 'right', borderBottom: '1px solid #dee2e6', color: '#dc3545' }}>
                    -{formatCurrency(invoice.discount)}
                  </td>
                </tr>
              ) : null}
              <tr>
                <td colSpan={3} style={{ padding: '5px', textAlign: 'right', borderBottom: '2px solid #495057', fontSize: '12px' }}>
                  <strong>Grand Total:</strong>
                </td>
                <td style={{ padding: '5px', textAlign: 'right', borderBottom: '2px solid #495057', fontSize: '12px' }}>
                  <strong>{formatCurrency(invoice.grandTotal)}</strong>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {invoice.insuranceClaim && (
          <div className="receipt-section" style={{ backgroundColor: '#e7f3ff', padding: '10px', borderRadius: '6px', marginBottom: '12px', border: '1px solid #0d6efd' }}>
            <h4 style={{ fontSize: '11px', color: '#0d6efd', marginBottom: '6px', fontWeight: 'bold' }}>
              Insurance Claim
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', fontSize: '10px' }}>
              <div><strong>Provider:</strong> {invoice.insuranceClaim.provider}</div>
              <div><strong>Claim:</strong> {formatCurrency(invoice.insuranceClaim.claimAmount)}</div>
              <div><strong>Status:</strong> <span style={{ color: '#ffc107' }}>{invoice.insuranceClaim.status}</span></div>
            </div>
          </div>
        )}

        <div className="receipt-section" style={{ backgroundColor: '#f8f9fa', padding: '10px', borderRadius: '6px', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '12px', color: '#495057', marginBottom: '8px', borderBottom: '1px solid #dee2e6', paddingBottom: '4px' }}>
            Payment Details
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '8px' }}>
            <div style={{ fontSize: '11px' }}>
              <strong>Payment Amount:</strong>
              <div className="payment-amount-display" style={{ fontSize: '16px', color: '#198754', fontWeight: 'bold', marginTop: '3px' }}>
                {formatCurrency(payment.amount)}
              </div>
            </div>
            <div style={{ fontSize: '11px' }}>
              <strong>Payment Method:</strong>
              <div style={{ fontSize: '13px', marginTop: '3px' }}>
                {payment.paymentMethod}
              </div>
            </div>
          </div>
          {payment.paymentReference && (
            <p style={{ margin: '4px 0', fontSize: '11px' }}>
              <strong>Reference:</strong> {payment.paymentReference}
            </p>
          )}
          {payment.receivedBy && (
            <p style={{ margin: '4px 0', fontSize: '11px' }}>
              <strong>Received By:</strong> {payment.receivedBy.firstName} {payment.receivedBy.lastName}
            </p>
          )}
        </div>

        <div className="receipt-section" style={{ backgroundColor: isPaidInFull ? '#d1e7dd' : '#fff3cd', padding: '10px', borderRadius: '6px', border: `2px solid ${isPaidInFull ? '#198754' : '#ffc107'}`, marginBottom: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', alignItems: 'center' }}>
            <div>
              <p style={{ fontSize: '11px', margin: '0 0 3px 0', color: '#495057' }}>
                <strong>Total Paid:</strong>
              </p>
              <p className="balance-display" style={{ fontSize: '16px', margin: '0', color: '#198754', fontWeight: 'bold' }}>
                {formatCurrency(invoice.paidAmount)}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '11px', margin: '0 0 3px 0', color: '#495057' }}>
                <strong>Balance:</strong>
              </p>
              <p className="balance-display" style={{ fontSize: '16px', margin: '0', color: isPaidInFull ? '#198754' : '#dc3545', fontWeight: 'bold' }}>
                {formatCurrency(invoice.balance)}
              </p>
            </div>
          </div>
          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #dee2e6', textAlign: 'center' }}>
            <p style={{ fontSize: '13px', margin: '0', fontWeight: 'bold', color: isPaidInFull ? '#198754' : '#856404' }}>
              {isPaidInFull ? '✓ PAID IN FULL' : '⚠ OUTSTANDING BALANCE'}
            </p>
          </div>
        </div>

        <div className="receipt-section" style={{ backgroundColor: '#f8f9fa', padding: '10px', borderRadius: '6px', textAlign: 'center' }}>
          <p style={{ fontSize: '12px', color: '#198754', fontWeight: 'bold', marginBottom: '5px' }}>
            Thank you for your payment!
          </p>
          <p style={{ fontSize: '10px', color: '#6c757d', margin: '3px 0' }}>
            Please keep this receipt for your records.
          </p>
        </div>

        <div className="receipt-footer" style={{ marginTop: '15px', paddingTop: '10px', borderTop: '1px solid #dee2e6', textAlign: 'center' }}>
          <p style={{ fontSize: '10px', color: '#6c757d', margin: '2px 0' }}>
            Life Point Medical Centre | Professional Healthcare Services
          </p>
          <p style={{ fontSize: '9px', color: '#6c757d', margin: '2px 0' }}>
            Generated: {formatDate(new Date())} at {formatTime(new Date())}
          </p>
        </div>
      </div>
      </>
    );
  }
);

PaymentReceipt.displayName = 'PaymentReceipt';

export default PaymentReceipt;
