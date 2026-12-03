
import React, { useState } from 'react';
import type { CalculationResult } from '../types/cad';
import {
  compareModelNames,
  WINDOW_MODELS,
  type WindowModelId,
} from '../utils/slidingCalculations';
import { getModelColor } from '../utils/modelColors';
import {
  generateWorkshopOrderPDF,
  generateGlassFactoryOrderPDF,
} from '../utils/pdfGenerator';
import {
  formatOriginalDimensions,
  getMeasurementUnitHeader,
} from '../utils/measurementFormatting';
import { Download, Printer, X, FileSpreadsheet, Layers } from 'lucide-react';
import './A4FabricationModal.css';

export interface A4FabricationModalProps {
  isOpen: boolean;
  onClose: () => void;
  results: CalculationResult[];
  initialSheetType?: 'workshop' | 'glass';
  language?: 'en' | 'ta';
  isTamil?: boolean;
  initialCustomerName?: string;
  initialCustomerPhone?: string;
  customerSerial?: string;
  projectName?: string;
  projectSerial?: string;
}

export const A4FabricationModal: React.FC<A4FabricationModalProps> = ({
  isOpen,
  onClose,
  results,
  initialSheetType = 'workshop',
  language = 'en',
  isTamil: isTamilProp,
  initialCustomerName = '',
  initialCustomerPhone = '',
  customerSerial = '',
  projectName = '',
  projectSerial = '',
}) => {
  const isTamil = isTamilProp ?? (language === 'ta');
  const t = (ta: string, en: string) => (isTamil ? ta : en);

  const [sheetType, setSheetType] = useState<'workshop' | 'glass'>(initialSheetType);
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerPhone, setCustomerPhone] = useState(initialCustomerPhone);
  const [orderDate, setOrderDate] = useState(() => new Date().toLocaleDateString('en-GB'));
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const orderedResults = [...results].sort((first, second) => {
    const firstModelName =
      WINDOW_MODELS.find(
        (model) => model.id === (first.input.modelId as WindowModelId)
      )?.name || first.input.modelId || '';
    const secondModelName =
      WINDOW_MODELS.find(
        (model) => model.id === (second.input.modelId as WindowModelId)
      )?.name || second.input.modelId || '';
    return compareModelNames(firstModelName, secondModelName);
  });

  const hasMeshOutput = (result: CalculationResult) =>
    Boolean(
      result.additionalPanels?.some(
        (panel) =>
          /mesh/i.test(panel.shutterType || '') &&
          panel.heightMM > 0 &&
          panel.widthMM > 0
      )
    );
  const hasMullionOutput = (result: CalculationResult) => {
    const mullionLength = result.mullionMM ?? result.frame.mullionCutMM;
    return mullionLength !== undefined && mullionLength > 0;
  };
  const showMeshColumn = results.some(hasMeshOutput);
  const showMullionColumn = results.some(hasMullionOutput);
  const measurementUnitHeader = getMeasurementUnitHeader(
    results.map((result) => result.input),
    isTamil ? 'ta' : 'en'
  );
  const measurementUnitText =
    measurementUnitHeader === 'Inches'
      ? t('அங்குலத்தில்', 'Enter in Inches')
      : `${t('அளவீட்டு அலகு', 'Unit')}: ${measurementUnitHeader}`;

  if (!isOpen) return null;

  const handleDownloadPDF = async () => {
    setIsExporting(true);
    setExportError('');

    try {
      const options = {
        customerName: customerName.trim() || 'General Customer',
        customerPhone: customerPhone.trim(),
        customerSerial: customerSerial.trim(),
        projectName: projectName.trim(),
        projectSerial: projectSerial.trim(),
        date: orderDate,
        isTamil,
      };

      const doc = sheetType === 'workshop'
        ? await generateWorkshopOrderPDF(results, options)
        : await generateGlassFactoryOrderPDF(results, options);

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = sheetType === 'workshop'
        ? `LS_Interiors_Workshop_Order_${timestamp}.pdf`
        : `LS_Interiors_Glass_Factory_Order_${timestamp}.pdf`;

      doc.save(fileName);
    } catch (err) {
      console.error('Failed to export PDF:', err);
      setExportError(
        err instanceof Error ? err.message : 'Unable to generate the PDF.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = async () => {
    try {
      const options = {
        customerName: customerName.trim() || 'General Customer',
        customerPhone: customerPhone.trim(),
        customerSerial: customerSerial.trim(),
        projectName: projectName.trim(),
        projectSerial: projectSerial.trim(),
        date: orderDate,
        isTamil,
      };

      const doc = sheetType === 'workshop'
        ? await generateWorkshopOrderPDF(results, options)
        : await generateGlassFactoryOrderPDF(results, options);

      doc.autoPrint();
      window.open(doc.output('bloburl'), '_blank');
    } catch (err) {
      console.error('Failed to trigger print:', err);
      setExportError(
        err instanceof Error ? err.message : 'Unable to prepare the PDF for printing.'
      );
    }
  };

  return (
    <div className="a4-modal-backdrop" onClick={onClose}>
      <div className="a4-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="a4-modal-header">
          <h3 className="a4-modal-title">
            <FileSpreadsheet className="w-5 h-5 text-blue-500" />
            <span>{t('அதிகாரப்பூர்வ A4 PDF தயாரிப்பு மையம்', 'Official A4 Vector Order Sheet Export')}</span>
          </h3>

          <div className="a4-modal-tab-group">
            <button
              type="button"
              onClick={() => setSheetType('workshop')}
              className={`a4-modal-tab-btn ${sheetType === 'workshop' ? 'active' : ''}`}
            >
              📋 {t('பட்டறை கட்டிங் தாள்', 'Workshop Sheet')}
            </button>

            <button
              type="button"
              onClick={() => setSheetType('glass')}
              className={`a4-modal-tab-btn ${sheetType === 'glass' ? 'active' : ''}`}
            >
              🪟 {t('கிளாஸ் ஆர்டர்', 'Glass Factory')}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
            }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="a4-modal-body">
          {/* Metadata Inputs */}
          <div className="a4-inputs-grid">
            <div className="a4-input-group">
              <label>{t('வாடிக்கையாளர் பெயர்', 'Customer Name')}</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t('உ.ம். கிஷோர்', 'e.g. Kishore')}
              />
            </div>

            <div className="a4-input-group">
              <label>{t('தொலைபேசி எண்', 'Phone Number')}</label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={t('உ.ம். 9876543210', 'e.g. 9876543210')}
              />
            </div>

            <div className="a4-input-group">
              <label>{t('தேதி', 'Order Date')}</label>
              <input
                type="text"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
              />
            </div>
          </div>

          {/* Sheet Preview */}
          <div className="a4-preview-container">
            <div className="a4-preview-sheet">
              {/* Sheet Header */}
              <div className="a4-sheet-header">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {(sheetType === 'workshop'
                      ? customerSerial
                      : projectSerial) && (
                      <span
                        style={{
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          letterSpacing: '0.5px',
                        }}
                      >
                        {sheetType === 'workshop'
                          ? customerSerial
                          : projectSerial}
                      </span>
                    )}

                    <strong
                      style={{
                        fontSize: '14px',
                        color: '#1d4ed8',
                        letterSpacing: '0.3px',
                      }}
                    >
                      LS INTERIORS — {sheetType === 'workshop'
                        ? t('பட்டறை தயாரிப்பு ஆர்டர்', 'FABRICATION WORK ORDER')
                        : t('கிளாஸ் தொழிற்சாலை கட்டிங் ஆர்டர்', 'GLASS FACTORY CUT ORDER')}
                    </strong>
                  </div>

                  <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>
                    {t('தேதி', 'Date')}: {orderDate}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: '10px',
                    color: '#334155',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>
                    {t('வாடிக்கையாளர்', 'Customer')}: <strong>{customerName || t('பொது வாடிக்கையாளர்', 'General Customer')}</strong>
                    {customerPhone ? ` (${customerPhone})` : ''}
                    {projectName
                      ? ` | ${t('திட்டம்', 'Project')}: ${projectSerial ? `[${projectSerial}] ` : ''}${projectName}`
                      : ''}
                  </span>

                  <span style={{ fontWeight: 600 }}>
                    {orderedResults.length} {t('மொத்த ஜன்னல்கள்', 'Windows Total')}
                  </span>
                </div>
              </div>

              {/* Workshop Fabrication Table */}
              {sheetType === 'workshop' ? (
                <div className="a4-table-responsive-wrapper">
                  <table className="a4-sheet-table">
                    <thead>
                      <tr>
                        <th rowSpan={2} style={{ width: '40px' }}>
                          {t('வ.எண்', 'S.No')}
                        </th>

                        <th rowSpan={2} style={{ width: '140px' }}>
                          {t('உயரம் × அகலம்', 'Height × Width')}
                          <div className="a4-sub-th">{measurementUnitText}</div>
                        </th>

                        <th colSpan={2} style={{ width: '96px' }}>
                          {t('வெளி சட்டகம் (mm)', 'Outer Frame (mm)')}
                        </th>

                        <th colSpan={3} style={{ width: '250px' }}>
                          {t('மாடல் விவரம்', 'Model Details')}
                        </th>

                        <th colSpan={4} style={{ width: '160px' }}>
                          {t('ஷட்டர் கட்டிங் (mm)', 'Sash Cut (mm)')}
                        </th>

                        {showMeshColumn && (
                          <th colSpan={2} style={{ width: '100px' }}>
                            {t('2.5T கொசு வலை (mm)', '2.5T Mesh (mm)')}
                          </th>
                        )}

                        {showMullionColumn && (
                          <th rowSpan={2} style={{ width: '80px' }}>
                            {t('முல்லியன் (mm)', 'Mullion (mm)')}
                          </th>
                        )}

                        <th rowSpan={2} style={{ width: '65px' }}>
                          {t('இன்டர்லாக் (mm)', 'Interlock (mm)')}
                        </th>

                        <th colSpan={3} style={{ width: '140px' }}>
                          {t('கண்ணாடி கட்டிங் (mm)', 'Glass Cut (mm)')}
                        </th>

                        <th rowSpan={2} style={{ width: '85px' }}>
                          {t('கண்ணாடி வகை', 'Glass Type')}
                        </th>

                        <th rowSpan={2} style={{ width: '60px' }}>
                          {t('ஜன்னல் எண்', 'Window No.')}
                        </th>
                      </tr>

                      <tr className="a4-sub-heading">
                        <th>H</th>
                        <th>W</th>
                        <th style={{ width: '130px' }}>{t('மாடல் பெயர்', 'Model Name')}</th>
                        <th style={{ width: '60px' }}>{t('மாடல் வகை', 'Model Type')}</th>
                        <th style={{ width: '60px' }}>{t('பொருள்', 'Material')}</th>

                        <th>H</th>
                        <th>W</th>
                        <th>{t('உயரம் எண்', 'H Pcs')}</th>
                        <th>{t('அகலம் எண்', 'W Pcs')}</th>

                        {showMeshColumn && (
                          <>
                            <th>H</th>
                            <th>W</th>
                          </>
                        )}

                        <th>H</th>
                        <th>W</th>
                        <th>{t('எண்', 'Qty')}</th>
                      </tr>
                    </thead>

                    <tbody>
                      {orderedResults.map((r, i) => {
                        const windowLabel =
                          r.input.windowLabel || `W${i + 1}`;
                        const modelDef =
                          WINDOW_MODELS.find(
                            (m) => m.id === (r.input.modelId as WindowModelId)
                          ) ||
                          WINDOW_MODELS.find(
                            (m) => m.name === r.ruleProfileName
                          ) ||
                          WINDOW_MODELS[0];

                        const material =
                          modelDef?.material || `${r.frame.profileDepthMM} mm`;

                        const rowColor = getModelColor(
                          r.input.modelId,
                          r.input.identificationColor
                        );

                        const originalDimensions = formatOriginalDimensions(
                          r.input
                        );

                        const sashHPcs = r.panel.heightMM > 0
                          ? (r.panel.verticalPieces ||
                            (r.panel.count ? r.panel.count * 2 : 2))
                          : '-';

                        const sashWPcs = r.panel.widthMM > 0
                          ? (r.panel.horizontalPieces ||
                            (r.panel.count ? r.panel.count * 2 : 2))
                          : '-';

                        const meshPanel = r.additionalPanels?.find(
                          (panel) =>
                            /mesh/i.test(panel.shutterType || '') &&
                            panel.heightMM > 0 &&
                            panel.widthMM > 0
                        );

                        return (
                          <tr key={r.id || i} style={{ backgroundColor: rowColor }}>
                            <td
                              className="a4-center a4-bold text-blue"
                              style={{ borderLeft: `5px solid ${rowColor}` }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '5px',
                                }}
                              >
                                <span
                                  className="a4-row-color-swatch"
                                  style={{ backgroundColor: rowColor }}
                                />
                                <span>{windowLabel}</span>
                              </div>
                            </td>

                            <td
                              className="a4-center"
                              style={{ whiteSpace: 'nowrap', minWidth: '140px' }}
                            >
                              {[originalDimensions.height, originalDimensions.width]
                                .filter(Boolean)
                                .join(' × ')}
                            </td>

                            <td className="a4-center a4-bold">
                              {r.convertedHeightMM}
                            </td>

                            <td className="a4-center a4-bold">
                              {r.convertedWidthMM}
                            </td>

                            <td
                              className="a4-left a4-bold"
                              style={{ fontSize: '9.5px' }}
                            >
                              {modelDef?.name || r.ruleProfileName}
                            </td>

                            <td className="a4-center">
                              {modelDef?.shortCode || r.input.modelId}
                            </td>

                            <td className="a4-center">
                              <span className="a4-material-pill">
                                {material}
                              </span>
                            </td>

                            <td className="a4-center a4-bold text-green">
                              {r.panel.heightMM > 0 ? r.panel.heightMM : '-'}
                            </td>

                            <td className="a4-center a4-bold text-green">
                              {r.panel.widthMM > 0 ? r.panel.widthMM : '-'}
                            </td>

                            <td className="a4-center">{sashHPcs}</td>
                            <td className="a4-center">{sashWPcs}</td>

                            {showMeshColumn && (
                              <>
                                <td className="a4-center a4-bold text-green">
                                  {meshPanel ? meshPanel.heightMM : ''}
                                </td>
                                <td className="a4-center a4-bold text-green">
                                  {meshPanel ? meshPanel.widthMM : ''}
                                </td>
                              </>
                            )}

                            {showMullionColumn && (
                              <td className="a4-center a4-bold">
                                {hasMullionOutput(r)
                                  ? `${r.mullionMM ?? r.frame.mullionCutMM}`
                                  : ''}
                              </td>
                            )}

                            <td className="a4-center">
                              {r.interlockMM ? r.interlockMM : '-'}
                            </td>

                            <td className="a4-center a4-bold text-sky">
                              {r.mirror &&
                              r.mirror.count > 0 &&
                              r.mirror.heightMM > 0
                                ? r.mirror.heightMM
                                : '-'}
                            </td>

                            <td className="a4-center a4-bold text-sky">
                              {r.mirror &&
                              r.mirror.count > 0 &&
                              r.mirror.widthMM > 0
                                ? r.mirror.widthMM
                                : '-'}
                            </td>

                            <td className="a4-center">
                              {r.mirror && r.mirror.count > 0
                                ? `${r.mirror.count} pcs`
                                : '-'}
                            </td>

                            <td className="a4-center">
                              {r.input.glassType?.trim() || ''}
                            </td>

                            <td className="a4-center a4-bold text-blue">
                              {windowLabel}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                /* Glass Factory Table - Existing Functionality Preserved */
                <div className="a4-table-responsive-wrapper">
                  <table className="a4-sheet-table">
                    <thead>
                      <tr>
                        <th style={{ width: '40px' }}>{t('வ.எண்', 'S.No')}</th>
                        <th style={{ width: '70px' }}>{t('ஜன்னல்', 'Window')}</th>
                        <th style={{ width: '100px' }}>{t('வெளி சட்டகம் (mm)', 'Outer Frame (mm)')}</th>
                        <th>{t('கண்ணாடி உயரம் (mm)', 'Glass Height (mm)')}</th>
                        <th>{t('கண்ணாடி அகலம் (mm)', 'Glass Width (mm)')}</th>
                        <th style={{ width: '80px' }}>{t('எண்ணிக்கை', 'Qty (Pcs)')}</th>
                        <th style={{ width: '90px' }}>{t('மொத்த பரப்பளவு', 'Total Area')}</th>
                        <th>{t('கண்ணாடி விவரம்', 'Glass Specification')}</th>
                      </tr>
                    </thead>

                    <tbody>
                      {orderedResults
                        .filter(
                          (r) =>
                            r.mirror &&
                            r.mirror.count > 0 &&
                            r.mirror.heightMM > 0 &&
                            r.mirror.widthMM > 0
                        )
                        .map((r, i) => {
                          const rowColor = getModelColor(
                            r.input.modelId,
                            r.input.identificationColor
                          );

                          const h = r.mirror?.heightMM || 0;
                          const w = r.mirror?.widthMM || 0;
                          const qty = r.mirror?.count || 0;
                          const sqft = ((h * w * qty) / 92903.04).toFixed(2);

                          return (
                            <tr key={r.id || i} style={{ backgroundColor: rowColor }}>
                              <td className="a4-center a4-bold">
                                {i + 1}
                              </td>

                              <td
                                className="a4-center a4-bold text-blue"
                                style={{ borderLeft: `5px solid ${rowColor}` }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '5px',
                                  }}
                                >
                                  <span
                                    className="a4-row-color-swatch"
                                    style={{ backgroundColor: rowColor }}
                                  />
                                  <span>
                                    {r.input.windowLabel || `W${i + 1}`}
                                  </span>
                                </div>
                              </td>

                              <td className="a4-center">
                                {r.convertedHeightMM} × {r.convertedWidthMM}
                              </td>

                              <td className="a4-center a4-bold text-green">
                                {h}
                              </td>

                              <td className="a4-center a4-bold text-green">
                                {w}
                              </td>

                              <td className="a4-center a4-bold">
                                {qty} pcs
                              </td>

                              <td className="a4-center a4-bold">
                                {sqft} sq.ft
                              </td>

                              <td
                                className="a4-left"
                                style={{ paddingLeft: '8px' }}
                              >
                                {r.input.glassType?.trim()
                                  ? `${r.input.glassType.trim()} (Polished Edges)`
                                  : ''}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Sheet Footer */}
              <div className="a4-sheet-footer">
                <span>
                  {t(
                    'அதிகாரப்பூர்வ L.S. INTERIORS பட்டறை தயாரிப்பு ஆர்டர் • அனைத்து சூத்திரங்களும் சரிபார்க்கப்பட்டன',
                    'Official L.S. INTERIORS Workshop Fabrication Order • All Sum Formulas & Deductions Verified'
                  )}
                </span>
                <span>
                  {t('அங்கீகரிக்கப்பட்ட கையொப்பம்', 'Authorized Workshop Signature')}: ______________________
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="a4-modal-footer">
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>
            <Layers className="w-4 h-4 inline mr-1" />
            {orderedResults.length}{' '}
            {t('ஜன்னல்கள் ஏற்றுமதிக்குத் தயார்', 'windows ready for export')}
          </span>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={handlePrint}
              className="a4-action-btn a4-close-btn"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Printer className="w-4 h-4" />
              <span>{t('அச்சிடு', 'Print')}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isExporting}
              className="a4-download-btn"
            >
              <Download className="w-4 h-4" />
              <span>
                {isExporting
                  ? t('உருவாக்கப்படுகிறது...', 'Generating...')
                  : t(
                      'HD வெக்டார் PDF பதிவிறக்கு',
                      'Download HD Vector PDF'
                    )}
              </span>
            </button>
          </div>
        </div>
        {exportError && (
          <div
            role="alert"
            style={{ color: '#fca5a5', padding: '0 24px 12px', fontSize: '12px' }}
          >
            {t('PDF ஏற்றுமதி தோல்வியடைந்தது', 'PDF export failed')}: {exportError}
          </div>
        )}
      </div>
    </div>
  );
};
