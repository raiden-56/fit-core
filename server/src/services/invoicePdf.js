import PDFDocument from 'pdfkit';

const inr = (paise) => `INR ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

/** Streams a PDF invoice to the given writable (e.g. Express res). */
export function renderInvoicePdf(invoice, out) {
  const { payment, gym } = invoice;
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.pipe(out);
  const seller = invoice.kind === 'SAAS'
    ? { name: 'FITCORE Technologies', line: 'Gym management platform', email: 'billing@fitcore.app' }
    : { name: gym.name, line: [gym.address, gym.city].filter(Boolean).join(', '), email: gym.email || '' };

  doc.rect(0, 0, doc.page.width, 90).fill('#101827');
  doc.fillColor('#C6FF4D').fontSize(24).font('Helvetica-Bold').text('FITCORE', 50, 32);
  doc.fillColor('#ffffff').fontSize(10).font('Helvetica').text(invoice.kind === 'SAAS' ? 'SaaS subscription invoice' : 'Membership invoice', 50, 60);
  doc.fillColor('#ffffff').fontSize(12).text(`Invoice ${invoice.number}`, 300, 36, { align: 'right', width: 245 });
  doc.fontSize(9).text(new Date(invoice.issuedAt).toDateString(), 300, 54, { align: 'right', width: 245 });

  doc.fillColor('#101827').fontSize(10).font('Helvetica-Bold').text('From', 50, 120);
  doc.font('Helvetica').text(seller.name).text(seller.line || '').text(seller.email || '');
  doc.font('Helvetica-Bold').text('Bill to', 320, 120);
  const b = invoice.billTo || {};
  doc.font('Helvetica').text(b.name || '', 320).text(b.email || '', 320).text(b.phone || b.address || '', 320);
  if (b.gst) doc.text(`GSTIN: ${b.gst}`, 320);

  let y = 220;
  doc.rect(50, y, 495, 24).fill('#F3F5F7');
  doc.fillColor('#101827').font('Helvetica-Bold').text('Description', 60, y + 7).text('Amount', 440, y + 7, { width: 95, align: 'right' });
  y += 34;
  doc.font('Helvetica');
  for (const item of invoice.items || []) {
    doc.text(item.description, 60, y, { width: 360 }).text(inr(item.amount), 440, y, { width: 95, align: 'right' });
    y += 22;
  }
  y += 10;
  doc.moveTo(300, y).lineTo(545, y).strokeColor('#e5e7eb').stroke();
  y += 10;
  const row = (label, val, bold) => { doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(label, 300, y).text(val, 440, y, { width: 95, align: 'right' }); y += 18; };
  row('Subtotal', inr(invoice.subtotal));
  row('GST (18%)', inr(invoice.tax));
  row('Total paid', inr(invoice.total), true);

  doc.font('Helvetica').fontSize(9).fillColor('#6b7280');
  doc.text(`Payment ${payment.status} via ${payment.method || payment.provider}${payment.razorpayPaymentId ? ` · Ref ${payment.razorpayPaymentId}` : ''}`, 50, y + 20);
  if (payment.isDemo) doc.fillColor('#b45309').text('DEMO TRANSACTION – generated in development mode, no money was charged.', 50, y + 36);
  doc.end();
}
