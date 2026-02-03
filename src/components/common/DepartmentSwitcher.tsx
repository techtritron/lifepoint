"use client";
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { apiClient } from '@/lib/services/api-client';
import { ModulePermission } from '@/types/emr';
import { 
  QUEUE_MODULE_DISPLAY_NAMES, 
  QUEUE_MODULE_ICONS,
  ADMIN_DASHBOARD_KEY
} from '@/lib/constants/queueModules';

type DashboardModule = ModulePermission | typeof ADMIN_DASHBOARD_KEY;

interface DepartmentContext {
  activeQueueModule: DashboardModule;
  effectiveQueueModules: DashboardModule[];
  canSwitchContext: boolean;
}

interface DepartmentSwitcherProps {
  onContextChange?: (newModule: DashboardModule) => void;
  variant?: 'dropdown' | 'pills' | 'compact' | 'card';
  className?: string;
}

const MODULE_COLORS: Record<string, string> = {
  [ADMIN_DASHBOARD_KEY]: '#003366',
  [ModulePermission.QUEUE_FRONT_DESK]: '#0D6EFD',
  [ModulePermission.QUEUE_NURSE]: '#0DCAF0',
  [ModulePermission.QUEUE_DOCTOR]: '#198754',
  [ModulePermission.QUEUE_LAB]: '#6F42C1',
  [ModulePermission.QUEUE_PHARMACY]: '#FD7E14',
  [ModulePermission.QUEUE_BILLING]: '#DC3545',
  [ModulePermission.ACCOUNTING]: '#20C997',
};

export default function DepartmentSwitcher({ 
  onContextChange, 
  variant = 'dropdown',
  className = '' 
}: DepartmentSwitcherProps) {
  const { data: session } = useSession();
  const [context, setContext] = useState<DepartmentContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchContext = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiClient.get<{ context: DepartmentContext }>('/api/staff/context', {
        showErrorToast: false
      });
      setContext(response.context);
    } catch (error) {
      console.error('Failed to fetch department context:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user) {
      fetchContext();
    }
  }, [session, fetchContext]);

  const handleSwitch = async (newModule: DashboardModule) => {
    if (!context || newModule === context.activeQueueModule) return;
    
    try {
      setSwitching(true);
      const response = await apiClient.post<{ context: DepartmentContext }>(
        '/api/staff/context',
        { activeQueueModule: newModule },
        { successMessage: `Switched to ${QUEUE_MODULE_DISPLAY_NAMES[newModule] || newModule}` }
      );
      
      setContext(response.context);
      onContextChange?.(newModule);
    } catch (error) {
      console.error('Failed to switch department:', error);
    } finally {
      setSwitching(false);
    }
  };

  if (loading) {
    return (
      <div className={`d-flex align-items-center ${className}`}>
        <span className="spinner-border spinner-border-sm me-2" role="status" />
        <span className="text-muted small">Loading...</span>
      </div>
    );
  }

  if (!context || !context.canSwitchContext) {
    return null;
  }

  if (variant === 'pills') {
    return (
      <div className={`department-switcher-pills ${className}`}>
        <div className="d-flex align-items-center flex-wrap gap-2 p-2 rounded-3" 
             style={{ backgroundColor: 'rgba(0, 51, 102, 0.05)' }}>
          <span className="text-muted small fw-medium me-1">
            <i className="ti ti-switch-horizontal me-1"></i>
            View as:
          </span>
          {context.effectiveQueueModules.map((module) => {
            const isActive = module === context.activeQueueModule;
            const color = MODULE_COLORS[module] || '#003366';
            return (
              <button
                key={module}
                type="button"
                className={`btn btn-sm d-inline-flex align-items-center gap-1 px-3 py-2 rounded-pill transition-all ${switching ? 'opacity-75' : ''}`}
                style={{
                  backgroundColor: isActive ? color : 'white',
                  color: isActive ? 'white' : color,
                  border: `2px solid ${color}`,
                  fontWeight: isActive ? 600 : 500,
                  boxShadow: isActive ? `0 2px 8px ${color}40` : 'none',
                  transform: isActive ? 'scale(1.02)' : 'scale(1)',
                  transition: 'all 0.2s ease'
                }}
                onClick={() => handleSwitch(module)}
                disabled={switching}
              >
                <i className={`ti ${QUEUE_MODULE_ICONS[module] || 'ti-building'}`}></i>
                <span>{QUEUE_MODULE_DISPLAY_NAMES[module]}</span>
                {isActive && <i className="ti ti-check ms-1" style={{ fontSize: '12px' }}></i>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (variant === 'card') {
    const activeColor = MODULE_COLORS[context.activeQueueModule] || '#003366';
    return (
      <div className={`department-switcher-card ${className}`} ref={dropdownRef}>
        <div className="card border-0 shadow-sm overflow-hidden" style={{ borderRadius: '12px' }}>
          <div 
            className="px-3 py-2 d-flex align-items-center justify-content-between"
            style={{ backgroundColor: `${activeColor}10` }}
          >
            <span className="text-muted small fw-medium">
              <i className="ti ti-building-community me-1"></i>
              Department
            </span>
            <span className="badge rounded-pill" style={{ backgroundColor: activeColor, color: 'white' }}>
              {context.effectiveQueueModules.length} Available
            </span>
          </div>
          <div className="card-body p-3">
            <div className="dropdown">
              <button
                className="btn w-100 d-flex align-items-center justify-content-between px-3 py-2 rounded-3"
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                aria-expanded={isOpen}
                disabled={switching}
                style={{ 
                  backgroundColor: activeColor,
                  color: 'white',
                  border: 'none'
                }}
              >
                <span className="d-flex align-items-center">
                  <i className={`ti ${QUEUE_MODULE_ICONS[context.activeQueueModule] || 'ti-building'} me-2 fs-5`}></i>
                  <span className="fw-semibold">
                    {switching ? 'Switching...' : QUEUE_MODULE_DISPLAY_NAMES[context.activeQueueModule]}
                  </span>
                </span>
                <i className={`ti ${isOpen ? 'ti-chevron-up' : 'ti-chevron-down'}`}></i>
              </button>
              <ul 
                className={`dropdown-menu w-100 border-0 shadow-lg ${isOpen ? 'show' : ''}`}
                style={{ borderRadius: '10px', marginTop: '8px' }}
              >
                <li className="dropdown-header small text-uppercase fw-semibold text-muted px-3">
                  Switch Department
                </li>
                <li><hr className="dropdown-divider my-1" /></li>
                {context.effectiveQueueModules.map((module) => {
                  const isActive = module === context.activeQueueModule;
                  const color = MODULE_COLORS[module] || '#003366';
                  return (
                    <li key={module}>
                      <button
                        className={`dropdown-item d-flex align-items-center py-2 px-3 ${isActive ? 'active' : ''}`}
                        type="button"
                        onClick={() => {
                          handleSwitch(module);
                          setIsOpen(false);
                        }}
                        style={{
                          backgroundColor: isActive ? `${color}15` : 'transparent',
                          color: isActive ? color : 'inherit',
                          borderRadius: '6px',
                          margin: '2px 8px'
                        }}
                      >
                        <span 
                          className="avatar avatar-xs rounded me-2 d-flex align-items-center justify-content-center"
                          style={{ backgroundColor: `${color}20`, color: color }}
                        >
                          <i className={`ti ${QUEUE_MODULE_ICONS[module] || 'ti-building'}`}></i>
                        </span>
                        <span className="fw-medium">{QUEUE_MODULE_DISPLAY_NAMES[module]}</span>
                        {isActive && <i className="ti ti-check ms-auto" style={{ color }}></i>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'compact') {
    const activeColor = MODULE_COLORS[context.activeQueueModule] || '#003366';
    return (
      <div className={`dropdown ${className}`} ref={dropdownRef} style={{ position: 'relative' }}>
        <button
          className="btn btn-sm dropdown-toggle d-flex align-items-center gap-2 px-3 py-2 rounded-pill"
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsOpen(!isOpen);
          }}
          aria-expanded={isOpen}
          disabled={switching}
          style={{
            backgroundColor: `${activeColor}15`,
            color: activeColor,
            border: `1px solid ${activeColor}30`,
            fontWeight: 500
          }}
        >
          <i className={`ti ${QUEUE_MODULE_ICONS[context.activeQueueModule] || 'ti-building'}`}></i>
          <span>{switching ? 'Switching...' : QUEUE_MODULE_DISPLAY_NAMES[context.activeQueueModule]}</span>
        </button>
        <ul 
          className={`dropdown-menu border-0 shadow-lg ${isOpen ? 'show' : ''}`}
          style={{ 
            position: 'absolute', 
            top: '100%', 
            left: 0, 
            zIndex: 1050,
            minWidth: '220px',
            borderRadius: '10px',
            marginTop: '4px',
            padding: '8px'
          }}
        >
          {context.effectiveQueueModules.map((module) => {
            const isActive = module === context.activeQueueModule;
            const color = MODULE_COLORS[module] || '#003366';
            return (
              <li key={module}>
                <button
                  className={`dropdown-item d-flex align-items-center py-2 px-3 rounded-2`}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSwitch(module);
                    setIsOpen(false);
                  }}
                  style={{
                    backgroundColor: isActive ? `${color}15` : 'transparent',
                    color: isActive ? color : 'inherit'
                  }}
                >
                  <span 
                    className="rounded-circle me-2 d-flex align-items-center justify-content-center"
                    style={{ 
                      width: '28px', 
                      height: '28px', 
                      backgroundColor: `${color}20`, 
                      color: color,
                      fontSize: '14px'
                    }}
                  >
                    <i className={`ti ${QUEUE_MODULE_ICONS[module] || 'ti-building'}`}></i>
                  </span>
                  <span className="fw-medium">{QUEUE_MODULE_DISPLAY_NAMES[module]}</span>
                  {isActive && <i className="ti ti-check ms-auto" style={{ color }}></i>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const activeColor = MODULE_COLORS[context.activeQueueModule] || '#003366';
  return (
    <div className={`department-switcher ${className}`} ref={dropdownRef}>
      <div className="card border-0 shadow-sm" style={{ borderRadius: '12px' }}>
        <div className="card-body p-3">
          <div className="d-flex align-items-center justify-content-between mb-2">
            <span className="text-muted small fw-medium">
              <i className="ti ti-building-community me-1"></i>
              Working As
            </span>
            {context.effectiveQueueModules.length > 1 && (
              <span className="badge rounded-pill" style={{ backgroundColor: `${activeColor}20`, color: activeColor }}>
                {context.effectiveQueueModules.length} Departments
              </span>
            )}
          </div>
          <div className="dropdown">
            <button
              className="btn w-100 d-flex align-items-center justify-content-between px-3 py-2"
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-expanded={isOpen}
              disabled={switching}
              style={{
                backgroundColor: `${activeColor}10`,
                border: `2px solid ${activeColor}30`,
                borderRadius: '10px',
                color: activeColor
              }}
            >
              <span className="d-flex align-items-center">
                <span 
                  className="rounded-circle me-2 d-flex align-items-center justify-content-center"
                  style={{ 
                    width: '32px', 
                    height: '32px', 
                    backgroundColor: activeColor, 
                    color: 'white' 
                  }}
                >
                  <i className={`ti ${QUEUE_MODULE_ICONS[context.activeQueueModule] || 'ti-building'}`}></i>
                </span>
                <span className="fw-semibold">
                  {switching ? 'Switching...' : QUEUE_MODULE_DISPLAY_NAMES[context.activeQueueModule]}
                </span>
              </span>
              <i className={`ti ${isOpen ? 'ti-chevron-up' : 'ti-chevron-down'}`}></i>
            </button>
            <ul 
              className={`dropdown-menu w-100 border-0 shadow-lg ${isOpen ? 'show' : ''}`}
              style={{ borderRadius: '10px', marginTop: '8px', padding: '8px' }}
            >
              <li className="dropdown-header small text-uppercase fw-semibold text-muted px-3 pb-2">
                Switch Department
              </li>
              {context.effectiveQueueModules.map((module) => {
                const isActive = module === context.activeQueueModule;
                const color = MODULE_COLORS[module] || '#003366';
                return (
                  <li key={module}>
                    <button
                      className={`dropdown-item d-flex align-items-center py-2 px-3 rounded-2 mb-1`}
                      type="button"
                      onClick={() => {
                        handleSwitch(module);
                        setIsOpen(false);
                      }}
                      style={{
                        backgroundColor: isActive ? `${color}15` : 'transparent',
                        color: isActive ? color : 'inherit'
                      }}
                    >
                      <span 
                        className="rounded-circle me-2 d-flex align-items-center justify-content-center"
                        style={{ 
                          width: '28px', 
                          height: '28px', 
                          backgroundColor: `${color}20`, 
                          color: color 
                        }}
                      >
                        <i className={`ti ${QUEUE_MODULE_ICONS[module] || 'ti-building'}`}></i>
                      </span>
                      <span className="fw-medium">{QUEUE_MODULE_DISPLAY_NAMES[module]}</span>
                      {isActive && <i className="ti ti-check ms-auto" style={{ color }}></i>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function useDepartmentContext() {
  const { data: session } = useSession();
  const [context, setContext] = useState<DepartmentContext | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchContext = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiClient.get<{ context: DepartmentContext }>('/api/staff/context', {
        showErrorToast: false
      });
      setContext(response.context);
    } catch (error) {
      console.error('Failed to fetch department context:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user) {
      fetchContext();
    }
  }, [session, fetchContext]);

  const switchContext = async (newModule: DashboardModule) => {
    if (!context || newModule === context.activeQueueModule) return;
    
    try {
      const response = await apiClient.post<{ context: DepartmentContext }>(
        '/api/staff/context',
        { activeQueueModule: newModule },
        { successMessage: `Switched to ${QUEUE_MODULE_DISPLAY_NAMES[newModule] || newModule}` }
      );
      setContext(response.context);
      return response.context;
    } catch (error) {
      console.error('Failed to switch department:', error);
      throw error;
    }
  };

  return {
    context,
    loading,
    switchContext,
    refetch: fetchContext
  };
}
