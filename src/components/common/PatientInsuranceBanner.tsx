"use client";
import React from 'react';

interface PatientInsuranceProps {
  patient: any;
  compact?: boolean;
}

export function PatientInsuranceBadge({ patient, compact = false }: PatientInsuranceProps) {
  if (!patient || typeof patient !== 'object') return null;

  const insurance = patient?.insurance;
  const insuranceProvider = typeof insurance?.insuranceId === 'object' ? insurance.insuranceId : null;
  const providerName = insuranceProvider?.name || (typeof insurance?.insuranceId === 'string' ? insurance.insuranceId : '');
  const policyNumber = insurance?.policyNumber || '';
  const coverage = insuranceProvider?.coveragePercentage;
  const hasInsurance = Boolean(providerName || policyNumber || patient?.patientType === 'Insurance');

  if (hasInsurance) {
    return (
      <span 
        className="badge bg-info text-white me-1 d-inline-flex align-items-center gap-1"
        style={{ fontSize: compact ? '0.72rem' : '0.8rem', padding: '4px 8px', fontWeight: 600 }}
        title={`Insurance Patient: ${providerName || 'Insured'} ${policyNumber ? `(Policy #${policyNumber})` : ''} ${coverage ? `[${coverage}% Coverage]` : ''}`}
      >
        <i className="ti ti-shield-check"></i>
        <span>
          INSURANCE{providerName ? `: ${providerName}` : ''}{coverage !== undefined && coverage !== null ? ` (${coverage}%)` : ''}
        </span>
      </span>
    );
  }

  return (
    <span 
      className="badge bg-warning text-dark me-1 d-inline-flex align-items-center gap-1"
      style={{ fontSize: compact ? '0.72rem' : '0.8rem', padding: '4px 8px', fontWeight: 600 }}
      title="Private Patient (Self-Pay)"
    >
      <i className="ti ti-cash"></i>
      <span>PRIVATE</span>
    </span>
  );
}

export function PatientInsuranceBanner({ patient }: PatientInsuranceProps) {
  if (!patient || typeof patient !== 'object') return null;

  const insurance = patient?.insurance;
  const insuranceProvider = typeof insurance?.insuranceId === 'object' ? insurance.insuranceId : null;
  const providerName = insuranceProvider?.name || (typeof insurance?.insuranceId === 'string' ? insurance.insuranceId : '');
  const providerType = insuranceProvider?.type || '';
  const providerCode = insuranceProvider?.code || '';
  const policyNumber = insurance?.policyNumber || '';
  const coverage = insuranceProvider?.coveragePercentage;
  const validUntil = insurance?.validUntil;
  const hasInsurance = Boolean(providerName || policyNumber || patient?.patientType === 'Insurance');

  return (
    <div className={`p-3 rounded mb-3 ${hasInsurance ? 'bg-info bg-opacity-10 border border-info' : 'bg-warning bg-opacity-10 border border-warning'}`}>
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
        <div className="flex-grow-1">
          <div className="d-flex align-items-center gap-2 mb-1">
            <i className={`ti ${hasInsurance ? 'ti-shield-check text-info fs-5' : 'ti-cash text-warning fs-5'}`}></i>
            <h6 className="mb-0 fw-bold" style={{ color: hasInsurance ? '#0c5460' : '#856404' }}>
              PAYMENT TYPE: {hasInsurance ? 'INSURANCE PATIENT' : 'PRIVATE PATIENT (SELF-PAY)'}
            </h6>
          </div>
          {hasInsurance ? (
            <div className="ms-4 mt-2">
              <div className="row g-2 small">
                <div className="col-12 col-md-6">
                  <span className="text-muted">Insurance Provider:</span>{' '}
                  <strong className="text-dark">{providerName || 'Insured Patient'} {providerCode ? `(${providerCode})` : ''}</strong>
                </div>
                {providerType && (
                  <div className="col-12 col-md-6">
                    <span className="text-muted">Category / Type:</span>{' '}
                    <strong className="text-dark">{providerType}</strong>
                  </div>
                )}
                {policyNumber && (
                  <div className="col-12 col-md-6">
                    <span className="text-muted">Policy Number:</span>{' '}
                    <strong className="text-dark">{policyNumber}</strong>
                  </div>
                )}
                {coverage !== undefined && coverage !== null && (
                  <div className="col-12 col-md-6">
                    <span className="text-muted">Coverage Level:</span>{' '}
                    <strong className="text-success">{coverage}% Covered</strong>
                  </div>
                )}
                {validUntil && (
                  <div className="col-12 col-md-6">
                    <span className="text-muted">Valid Until:</span>{' '}
                    <strong className="text-dark">{new Date(validUntil).toLocaleDateString()}</strong>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="mb-0 ms-4 small text-muted">
              This patient is self-paying. Services and medications will be billed directly to the patient.
            </p>
          )}
        </div>
        <div>
          <span className={`badge ${hasInsurance ? 'bg-info' : 'bg-warning text-dark'} fs-6 px-3 py-2`}>
            {hasInsurance ? 'INSURED' : 'PRIVATE'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default PatientInsuranceBanner;
