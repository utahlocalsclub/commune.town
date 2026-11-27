import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, taxYear, records, summary } = body;

    if (action === 'export_sheets') {
      const sheetConn = await resolveActingConnection(base44, 'googlesheets', user.id);
      if (!sheetConn?.accessToken) return Response.json({ error: 'Google Sheets is not connected for this account' }, { status: 400 });
      const accessToken = sheetConn.accessToken;

      // Create a new spreadsheet
      const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          properties: { title: `Tax Report ${taxYear}` },
          sheets: [{ properties: { title: 'Tax Records' } }]
        }),
      });
      if (!createRes.ok) {
        const err = await createRes.text();
        console.error('Sheets create error:', err);
        return Response.json({ error: 'Failed to create spreadsheet: ' + err }, { status: 500 });
      }
      const sheetData = await createRes.json();
      const spreadsheetId = sheetData.spreadsheetId;
      const sheetName = 'Tax Records';

      // Build rows
      const rows = [
        ['Date', 'Contact', 'Type', 'Description', 'From', 'To', 'Miles', 'Amount', 'Deduction', 'Status', 'Notes'],
      ];
      for (const r of (records || [])) {
        const ded = r.type === 'mileage' && r.miles ? (r.miles * 0.70).toFixed(2)
          : r.type === 'meals' && r.amount ? (r.amount * 0.5).toFixed(2)
          : (r.amount || 0).toFixed(2);
        rows.push([
          r.date || '',
          r.contact_name || '',
          r.type || '',
          r.description || '',
          r.from_address || '',
          r.to_address || '',
          String(r.miles || ''),
          String(r.amount || ''),
          ded,
          r.status || 'approved',
          r.notes || '',
        ]);
      }

      // Add summary rows
      rows.push([]);
      rows.push(['SUMMARY']);
      rows.push(['Total Miles', String(summary?.totalMiles || 0)]);
      rows.push(['Mileage Deduction', `$${(summary?.totalMileageDeduction || 0).toFixed(2)}`]);
      rows.push(['Meals (50%)', `$${(summary?.totalMealsDeduction || 0).toFixed(2)}`]);
      rows.push(['Expenses', `$${(summary?.totalExpenses || 0).toFixed(2)}`]);
      rows.push(['Grand Total', `$${(summary?.grandTotal || 0).toFixed(2)}`]);

      // Write data
      const writeRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1:K${rows.length}?valueInputOption=RAW`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: rows }),
      });
      if (!writeRes.ok) {
        const err = await writeRes.text();
        console.error('Sheets write error:', err);
        return Response.json({ error: 'Failed to write data: ' + err }, { status: 500 });
      }

      const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
      return Response.json({ success: true, url, spreadsheetId });
    }

    if (action === 'export_drive') {
      const driveConn = await resolveActingConnection(base44, 'googledrive', user.id);
      if (!driveConn?.accessToken) return Response.json({ error: 'Google Drive is not connected for this account' }, { status: 400 });
      const accessToken = driveConn.accessToken;

      // Build CSV content
      const csvLines = ['Date,Contact,Type,Description,From,To,Miles,Amount,Deduction,Status,Notes'];
      for (const r of (records || [])) {
        const ded = r.type === 'mileage' && r.miles ? (r.miles * 0.70).toFixed(2)
          : r.type === 'meals' && r.amount ? (r.amount * 0.5).toFixed(2)
          : (r.amount || 0).toFixed(2);
        const escape = (s) => `"${String(s || '').replace(/"/g, '""')}"`;
        csvLines.push([r.date, r.contact_name, r.type, r.description, r.from_address, r.to_address, r.miles, r.amount, ded, r.status || 'approved', r.notes].map(escape).join(','));
      }
      csvLines.push('');
      csvLines.push('SUMMARY');
      csvLines.push(`Total Miles,${summary?.totalMiles || 0}`);
      csvLines.push(`Mileage Deduction,$${(summary?.totalMileageDeduction || 0).toFixed(2)}`);
      csvLines.push(`Meals (50%),$${(summary?.totalMealsDeduction || 0).toFixed(2)}`);
      csvLines.push(`Expenses,$${(summary?.totalExpenses || 0).toFixed(2)}`);
      csvLines.push(`Grand Total,$${(summary?.grandTotal || 0).toFixed(2)}`);
      const csvContent = csvLines.join('\n');

      // Upload to Drive as a CSV file using multipart upload
      const boundary = 'taxboundary' + Date.now();
      const metadata = JSON.stringify({ name: `Tax Report ${taxYear}.csv`, mimeType: 'text/csv' });
      const bodyParts = [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
        `--${boundary}\r\nContent-Type: text/csv\r\n\r\n${csvContent}\r\n`,
        `--${boundary}--`,
      ].join('');
      const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: bodyParts,
      });
      if (!uploadRes.ok) {
        const err = await uploadRes.text();
        console.error('Drive upload error:', err);
        return Response.json({ error: 'Failed to upload to Drive: ' + err }, { status: 500 });
      }
      const fileData = await uploadRes.json();
      const url = fileData.webViewLink || `https://drive.google.com/file/d/${fileData.id}/view`;
      return Response.json({ success: true, url, fileId: fileData.id });
    }

    return Response.json({ error: 'Unknown action: ' + action }, { status: 400 });
  } catch (error) {
    console.error('taxExport error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});