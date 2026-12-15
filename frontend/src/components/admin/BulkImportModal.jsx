import React, { useState, useRef } from 'react';
import { FiX, FiUpload, FiDownload, FiAlertTriangle, FiCheckCircle, FiFileText } from 'react-icons/fi';
import api from '../../services/api';

const MODES = [
  { value: 'create_only', label: 'Add new products only', hint: 'Rows whose SKU already exists are reported as errors.' },
  { value: 'update_only', label: 'Update existing products only', hint: 'Matches by id or SKU. Blank cells never overwrite existing values.' },
  { value: 'upsert', label: 'Add new and update existing', hint: 'Matches by id or SKU; everything else is created.' },
];

const saveBlob = (data, filename) => {
  const url = window.URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

const errorText = (err) => {
  const d = err?.response?.data;
  if (d?.detail) return d.detail;
  if (typeof d === 'string' && d.length < 300) return d;
  return err?.message || 'Request failed. Please try again.';
};

/**
 * Bulk product import: choose file -> validate (nothing is saved) -> review -> confirm.
 * The server re-validates the whole file again when the import is confirmed.
 */
export default function BulkImportModal({ open, onClose, onImported }) {
  const [source, setSource] = useState('file'); // 'file' | 'sheet' | 'paste'
  const [file, setFile] = useState(null);
  const [sheetUrl, setSheetUrl] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [mode, setMode] = useState('create_only');
  const [createCategories, setCreateCategories] = useState(false);
  const [errorPolicy, setErrorPolicy] = useState('abort');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null); // validation response
  const [result, setResult] = useState(null); // final import response
  const [importFile, setImportFile] = useState(null); // the File that was validated
  const inputRef = useRef(null);

  if (!open) return null;

  const reset = () => {
    setReport(null);
    setResult(null);
    setError('');
    setImportFile(null);
  };

  const close = () => {
    reset();
    setFile(null);
    setSheetUrl('');
    setPasteText('');
    onClose();
  };

  // Turn whichever source the admin chose into one File object
  const resolveFile = async () => {
    if (source === 'file') {
      if (!file) throw new Error('Choose a .csv or .xlsx file first.');
      return file;
    }
    if (source === 'paste') {
      if (!pasteText.trim()) throw new Error('Paste your product rows (with the header row) first.');
      return new File([pasteText.trim()], 'pasted.csv', { type: 'text/csv' });
    }
    const match = sheetUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (!match) throw new Error('Invalid Google Sheet URL format.');
    const response = await fetch(`https://docs.google.com/spreadsheets/d/${match[1]}/gviz/tq?tqx=out:csv`);
    if (!response.ok) throw new Error('Unable to access the Google Sheet. Set link access to "Anyone with the link".');
    return new File([await response.text()], 'google-sheet.csv', { type: 'text/csv' });
  };

  const send = async (f, dryRun) => {
    const fd = new FormData();
    fd.append('file', f);
    fd.append('mode', mode);
    fd.append('dry_run', dryRun ? 'true' : 'false');
    fd.append('create_categories', createCategories ? 'true' : 'false');
    fd.append('error_policy', errorPolicy);
    const res = await api.post('/catalog/products/bulk-import/', fd);
    return res.data;
  };

  const handleValidate = async () => {
    reset();
    setBusy(true);
    try {
      const f = await resolveFile();
      const data = await send(f, true);
      setImportFile(f);
      setReport(data);
    } catch (err) {
      setError(err.response ? errorText(err) : err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await send(importFile, false);
      setResult(data);
      if (data.result?.imported) onImported?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const download = async (path, params, filename) => {
    try {
      const res = await api.get(path, { params, responseType: 'blob' });
      saveBlob(res.data, filename);
    } catch {
      setError('Download failed. Please try again.');
    }
  };

  const summary = report?.summary;
  const canConfirm = summary && summary.valid_rows > 0 && (summary.invalid_rows === 0 || errorPolicy === 'skip');
  const final = result?.result;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl border border-gray-100">
        <div className="flex justify-between items-center p-5 border-b border-gray-100 shrink-0">
          <div>
            <h3 className="text-base font-bold text-gray-800">Bulk Product Import</h3>
            <p className="text-[11px] text-gray-400 font-medium">Upload products under their categories and subcategories.</p>
          </div>
          <button type="button" onClick={close} className="text-gray-400 hover:text-gray-600 cursor-pointer"><FiX /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-xl font-medium whitespace-pre-line">{error}</div>
          )}

          {/* ---------- Final result ---------- */}
          {final ? (
            <div className="space-y-3">
              <div className={`p-4 rounded-2xl border text-xs font-bold flex items-start gap-2 ${
                final.imported ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}>
                {final.imported ? <FiCheckCircle className="mt-0.5 shrink-0" /> : <FiAlertTriangle className="mt-0.5 shrink-0" />}
                <span>{final.message}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Created" value={final.created} tone="text-emerald-600" />
                <Stat label="Updated" value={final.updated} tone="text-blue-600" />
                <Stat label="Not imported" value={final.failed} tone={final.failed ? 'text-rose-600' : 'text-gray-800'} />
              </div>
              {result.error_report_csv && (
                <button
                  onClick={() => saveBlob(result.error_report_csv, 'import-errors.csv')}
                  className="text-xs font-bold text-emerald-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <FiDownload /> Download error report
                </button>
              )}
              {result.errors?.length > 0 && <ErrorTable errors={result.errors} />}
            </div>
          ) : (
            <>
              {/* ---------- Step 1: file + options ---------- */}
              <div className="flex flex-wrap gap-2 items-center bg-emerald-50/60 border border-emerald-100 rounded-2xl p-3">
                <span className="text-[11px] font-bold text-emerald-800 mr-1">Step 1</span>
                <button onClick={() => download('/catalog/products/bulk-import/template/', { file_format: 'csv' }, 'qiyammart-product-import-template.csv')}
                  className="text-[11px] font-bold px-3 py-1.5 bg-white border border-emerald-200 text-emerald-700 rounded-lg hover:bg-emerald-50 flex items-center gap-1 cursor-pointer">
                  <FiDownload /> Template (CSV)
                </button>
                <button onClick={() => download('/catalog/products/bulk-import/template/', { file_format: 'xlsx' }, 'qiyammart-product-import-template.xlsx')}
                  className="text-[11px] font-bold px-3 py-1.5 bg-white border border-emerald-200 text-emerald-700 rounded-lg hover:bg-emerald-50 flex items-center gap-1 cursor-pointer">
                  <FiDownload /> Template (Excel)
                </button>
                <button onClick={() => download('/catalog/products/bulk-import/export/', { file_format: 'csv' }, 'qiyammart-products-export.csv')}
                  className="text-[11px] font-bold px-3 py-1.5 bg-white border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 flex items-center gap-1 cursor-pointer"
                  title="Export existing products (with ids) to fill in subcategories, then re-upload in 'Update' mode">
                  <FiFileText /> Export current products
                </button>
              </div>

              {/* Instructions banner for multiple variants & multiple images */}
              <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-3 text-xs space-y-1.5 text-blue-900">
                <div className="font-bold text-blue-800 flex items-center gap-1.5">
                  <span>💡 Bulk Import Formatting Tips:</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-blue-800">
                  <div className="bg-white/80 p-2 rounded-xl border border-blue-100/60">
                    <span className="font-bold text-gray-900 block mb-0.5">📸 Multiple Images:</span>
                    Separate URLs with commas or <code className="bg-blue-100 px-1 rounded">|</code> in the <b>image_url</b> column.
                    <p className="text-[10px] text-gray-500 mt-0.5">e.g. <code>https://img1.jpg, https://img2.jpg</code></p>
                  </div>
                  <div className="bg-white/80 p-2 rounded-xl border border-blue-100/60">
                    <span className="font-bold text-gray-900 block mb-0.5">⚖️ Multiple Variants:</span>
                    Add comma-separated weight, prices & optional discount in <b>variants</b>.
                    <p className="text-[10px] text-gray-500 mt-0.5">e.g. <code>1kg: 60: 50, 500g: 35: 30</code> or <code>1kg: 60, 500g: 35</code></p>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 border-b border-gray-100 pb-2">
                {[['file', 'Upload file'], ['sheet', 'Google Sheet link'], ['paste', 'Paste CSV']].map(([key, label]) => (
                  <button key={key} onClick={() => { setSource(key); reset(); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${source === key ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                    {label}
                  </button>
                ))}
              </div>

              {source === 'file' && (
                <button type="button" onClick={() => inputRef.current?.click()}
                  className="w-full border-2 border-dashed border-gray-200 hover:border-emerald-400 rounded-2xl p-6 text-center cursor-pointer transition">
                  <FiUpload className="mx-auto text-xl text-emerald-500 mb-1" />
                  <p className="text-xs font-bold text-gray-700">{file ? file.name : 'Choose a .csv or .xlsx file'}</p>
                  <p className="text-[10px] text-gray-400 mt-0.5">Up to 5 MB and 5,000 rows</p>
                  <input ref={inputRef} type="file" accept=".csv,.xlsx" className="hidden"
                    onChange={(e) => { setFile(e.target.files?.[0] || null); reset(); e.target.value = ''; }} />
                </button>
              )}
              {source === 'sheet' && (
                <input type="url" placeholder="https://docs.google.com/spreadsheets/d/..." value={sheetUrl}
                  onChange={(e) => { setSheetUrl(e.target.value); reset(); }}
                  className="w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 font-medium" />
              )}
              {source === 'paste' && (
                <textarea rows={6} placeholder={'name,category,subcategory,sku,price,stock_quantity\nApple,Fruits,Fresh Fruits,APL-1,120,50'}
                  value={pasteText} onChange={(e) => { setPasteText(e.target.value); reset(); }}
                  className="w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 font-mono" />
              )}

              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-gray-400 uppercase">Import mode</label>
                <select value={mode} onChange={(e) => { setMode(e.target.value); reset(); }}
                  className="w-full border border-gray-200 p-3 bg-gray-50 rounded-xl text-xs outline-none focus:border-emerald-500 font-bold text-gray-700">
                  {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
                <p className="text-[10px] text-gray-400">{MODES.find((m) => m.value === mode)?.hint}</p>

                <label className="flex items-start gap-2 text-xs font-bold text-gray-700 cursor-pointer pt-1">
                  <input type="checkbox" checked={createCategories} onChange={(e) => { setCreateCategories(e.target.checked); reset(); }}
                    className="accent-emerald-500 w-4 h-4 mt-0.5" />
                  <span>
                    Create missing categories / subcategories
                    <span className="block text-[10px] font-medium text-gray-400">Off by default. Unknown names are reported as errors instead of creating categories by accident.</span>
                  </span>
                </label>
              </div>

              <button onClick={handleValidate} disabled={busy}
                className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 cursor-pointer">
                {busy && !report ? 'Checking file...' : 'Step 2: Check file (nothing is saved yet)'}
              </button>

              {/* ---------- Step 2: validation report ---------- */}
              {summary && (
                <div className="space-y-3 pt-2 border-t border-gray-100">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <Stat label="Total rows" value={summary.total_rows} />
                    <Stat label="Valid" value={summary.valid_rows} tone="text-emerald-600" />
                    <Stat label="Invalid" value={summary.invalid_rows} tone={summary.invalid_rows ? 'text-rose-600' : 'text-gray-800'} />
                    <Stat label="Ignored" value={summary.ignored_rows} tone="text-gray-400" />
                  </div>
                  <p className="text-[11px] text-gray-500 font-medium">
                    Will create <b>{summary.to_create}</b> and update <b>{summary.to_update}</b> products
                    {summary.categories_to_create > 0 && <> and create <b>{summary.categories_to_create}</b> categories/subcategories</>}.
                    {summary.rows_with_warnings > 0 && <> {summary.rows_with_warnings} row(s) have warnings (e.g. no subcategory).</>}
                    {summary.ignored_columns?.length > 0 && <> Unknown columns ignored: {summary.ignored_columns.join(', ')}.</>}
                  </p>

                  {report.errors?.length > 0 && (
                    <>
                      <ErrorTable errors={report.errors} />
                      {report.errors_truncated && <p className="text-[10px] text-gray-400">Only the first errors are shown - download the error report for all of them.</p>}
                      <button onClick={() => saveBlob(report.error_report_csv, 'import-errors.csv')}
                        className="text-xs font-bold text-emerald-600 hover:underline flex items-center gap-1 cursor-pointer">
                        <FiDownload /> Download error report (CSV)
                      </button>
                    </>
                  )}

                  {summary.invalid_rows > 0 && summary.valid_rows > 0 && (
                    <div className="space-y-1.5 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      <p className="text-[11px] font-bold text-amber-800">Some rows are invalid. What should happen?</p>
                      <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
                        <input type="radio" name="policy" checked={errorPolicy === 'abort'} onChange={() => setErrorPolicy('abort')} className="accent-emerald-500" />
                        Import nothing until I fix the file
                      </label>
                      <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
                        <input type="radio" name="policy" checked={errorPolicy === 'skip'} onChange={() => setErrorPolicy('skip')} className="accent-emerald-500" />
                        Import the {summary.valid_rows} valid rows only (invalid rows are listed in the report)
                      </label>
                    </div>
                  )}

                  {report.preview?.length > 0 && (
                    <details className="text-xs">
                      <summary className="font-bold text-gray-500 cursor-pointer">Preview of valid rows ({report.preview.length} shown)</summary>
                      <div className="mt-2 overflow-x-auto border border-gray-100 rounded-xl">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-gray-50 text-gray-400 uppercase text-[10px]">
                            <tr>
                              <th className="p-2">Row</th>
                              <th className="p-2">Action</th>
                              <th className="p-2">Product</th>
                              <th className="p-2">Category</th>
                              <th className="p-2">Price</th>
                              <th className="p-2">Stock</th>
                              <th className="p-2">Variants</th>
                              <th className="p-2">Images</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {report.preview.map((r) => (
                              <tr key={r.row}>
                                <td className="p-2">{r.row}</td>
                                <td className="p-2 font-bold">{r.action === 'create' ? 'Add' : 'Update'}</td>
                                <td className="p-2">{r.name}</td>
                                <td className="p-2">{r.category}</td>
                                <td className="p-2 font-semibold">₹{r.price}</td>
                                <td className="p-2">{r.stock ? `${r.stock} ${r.stock_unit || ''}` : '—'}</td>
                                <td className="p-2 text-emerald-600 font-medium">{r.variants || '—'}</td>
                                <td className="p-2">{r.images_count > 0 ? `${r.images_count} 📸` : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}

                  <button onClick={handleConfirm} disabled={busy || !canConfirm}
                    className="w-full py-3 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-bold transition disabled:opacity-40 cursor-pointer">
                    {busy ? 'Importing...' : `Step 3: Confirm import (${summary.valid_rows} row${summary.valid_rows === 1 ? '' : 's'})`}
                  </button>
                  {!canConfirm && summary.invalid_rows > 0 && summary.valid_rows > 0 && errorPolicy === 'abort' && (
                    <p className="text-[10px] text-gray-400 text-center">Fix the invalid rows, or choose “Import the valid rows only”.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="p-4 border-t border-gray-100 flex justify-end shrink-0">
          <button onClick={close} className="px-5 py-2.5 text-xs font-bold text-gray-500 bg-gray-100 rounded-xl hover:bg-gray-200 transition cursor-pointer">
            {final ? 'Done' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = 'text-gray-800' }) {
  return (
    <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 text-center">
      <div className={`text-lg font-black ${tone}`}>{value}</div>
      <div className="text-[10px] font-bold uppercase text-gray-400">{label}</div>
    </div>
  );
}

function ErrorTable({ errors }) {
  return (
    <div className="max-h-56 overflow-auto border border-rose-100 rounded-xl">
      <table className="w-full text-left text-[11px]">
        <thead className="bg-rose-50 text-rose-400 uppercase text-[10px] sticky top-0">
          <tr><th className="p-2 w-14">Row</th><th className="p-2">Product</th><th className="p-2">Problem</th></tr>
        </thead>
        <tbody className="divide-y divide-rose-50">
          {errors.map((e, i) => (
            <tr key={`${e.row}-${i}`}>
              <td className="p-2 font-bold">{e.row}</td>
              <td className="p-2 text-gray-600">{e.name || e.sku || '—'}</td>
              <td className="p-2 text-rose-600">{(e.messages || []).join('; ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}