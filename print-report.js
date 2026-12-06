"use strict";

/* ============================================================================
   ACD BITTU LAB & HOSPITAL CLOUD — UNIFIED A4 PRINT & WHATSAPP ENGINE
   Supports:
   1. Combined Pathology Lab A4 Report (Multi-page, Widal 4x6 Matrix, QR, Barcode)
   2. Hospital OPD Prescription & Receipt Slip
   3. Hospital Surgery / Delivery Final Bill & Discharge Summary
   4. CP / Doctor Commission Payout Voucher
   5. Shift Cash Handover Closing Slip
   6. Direct Cloud WhatsApp API + WhatsApp Web/App Fallback
   ============================================================================ */

(function () {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  function getDesignKey(labId) {
    return "acd_report_design_" + (labId || "default");
  }

  function defaultDesign(lab = {}) {
    return {
      labName: lab?.name || "ACD BITTU HOSPITAL & LAB",
      tagline: "Multi-Speciality Hospital & Computerized Diagnostic Center",
      regNo: lab?.hospital_reg_no || "",
      phone: lab?.phone || "",
      email: "",
      address: lab?.address || "",
      accentColor: "#0b4fa8",
      headerLogo: "",
      headerBanner: "",
      waDeliveryMode: "cloud_api",
      waCloudUrl: "",
      waCloudToken: "",
      showHeader: true,
      showLabName: true,
      showReportBanner: true,
      marginTopMm: 10,
      headerHeightMm: 0,
      marginBottomMm: 9,
      marginSideMm: 12,
      patientGapMm: 2,
      reportGapMm: 2,
      patientBoxStyle: "boxed",
      fontFamily: "Arial, Helvetica, sans-serif",
      fontSize: "11px",
      headerFontSize: "20px",
      subHeaderFontSize: "10.5px",
      patientFontSize: "11px",
      testHeadingFontSize: "11.5px",
      rowSpacing: "4.5px",
      leftSigName: "Lab Technician / Staff",
      leftSigQual: "DMLT / Authorized Signatory",
      leftSigImg: "",
      rightSigName: "Dr. In-Charge / Pathologist",
      rightSigQual: "MBBS / MD / Consultant",
      rightSigImg: "",
      showQr: true,
      showUnit: true,
      showRef: true,
      showStatus: true,
      showAddress: true,
      showSampleType: true,
      footerNote: "Digitally generated via ACD BITTU LAB & HOSPITAL CLOUD. Valid for clinical correlation."
    };
  }

  function loadReportDesign(labId, lab = null) {
    const base = defaultDesign(lab || {});
    try {
      const saved = JSON.parse(localStorage.getItem(getDesignKey(labId)) || "null");
      if (saved && typeof saved === "object") {
        return Object.assign({}, base, saved, {
          labName: saved.labName || base.labName,
          phone: saved.phone || base.phone,
          address: saved.address || base.address
        });
      }
    } catch (e) {}
    return base;
  }

  async function saveReportDesign(labId, designObj, db = null) {
    if (!labId) return;
    localStorage.setItem(getDesignKey(labId), JSON.stringify(designObj));
    if (db && navigator.onLine) {
      try {
        await db.from("cloud_labs").update({
          name: designObj.labName || undefined,
          phone: designObj.phone || undefined,
          address: designObj.address || undefined,
          report_design: designObj
        }).eq("id", labId);
      } catch (e) {}
    }
  }

  async function syncReportDesignFromCloud(labId, lab = null, db = null) {
    if (!labId || !db || !navigator.onLine) return loadReportDesign(labId, lab);
    try {
      const { data } = await db
        .from("cloud_labs")
        .select("name,address,phone,report_design")
        .eq("id", labId)
        .maybeSingle();
      if (data?.report_design && typeof data.report_design === "object" && Object.keys(data.report_design).length) {
        const merged = Object.assign({}, defaultDesign(data), data.report_design);
        localStorage.setItem(getDesignKey(labId), JSON.stringify(merged));
        return merged;
      }
    } catch (e) {}
    return loadReportDesign(labId, lab);
  }

  function applyDesignCssVars(pageEl, d) {
    pageEl.style.setProperty("--report-margin-top", (d.marginTopMm ?? 10) + "mm");
    pageEl.style.setProperty("--report-header-min-h", (d.headerHeightMm ?? 0) + "mm");
    pageEl.style.setProperty("--report-margin-bottom", (d.marginBottomMm ?? 9) + "mm");
    pageEl.style.setProperty("--report-margin-side", (d.marginSideMm ?? 12) + "mm");
    pageEl.style.setProperty("--patient-gap-top", (d.patientGapMm ?? 2) + "mm");
    pageEl.style.setProperty("--report-gap-top", (d.reportGapMm ?? 2) + "mm");
    pageEl.style.setProperty("--report-accent", d.accentColor || "#0b4fa8");
    pageEl.style.setProperty("--report-font-family", d.fontFamily || "Arial, Helvetica, sans-serif");
    pageEl.style.setProperty("--report-font-size", d.fontSize || "11px");
    pageEl.style.setProperty("--report-header-size", d.headerFontSize || "20px");
    pageEl.style.setProperty("--report-sub-header-size", d.subHeaderFontSize || "10.5px");
    pageEl.style.setProperty("--report-patient-size", d.patientFontSize || "11px");
    pageEl.style.setProperty("--report-heading-size", d.testHeadingFontSize || "11.5px");
    pageEl.style.setProperty("--report-row-pad", d.rowSpacing || "4.5px");
  }

  function buildHeaderHtml(d) {
    if (d.showHeader === false) {
      return `<div class="acd-lab-header-spacer"></div>`;
    }
    if (d.headerBanner) {
      return `<img src="${esc(d.headerBanner)}" class="acd-lab-header-banner" alt="Header">`;
    }
    return `
      <div class="acd-lab-header">
        ${d.headerLogo ? `<img src="${esc(d.headerLogo)}" class="acd-lab-logo" alt="Logo">` : ""}
        <div class="acd-lab-info">
          ${d.showLabName !== false ? `<h1 class="acd-lab-name">${esc(d.labName)}</h1>` : ""}
          ${d.tagline ? `<div class="acd-lab-tagline">${esc(d.tagline)}</div>` : ""}
          <div class="acd-lab-contact">
            ${esc([
              d.address,
              d.phone ? "Helpline: " + d.phone : "",
              d.email ? "Email: " + d.email : "",
              d.regNo ? "Reg. No: " + d.regNo : ""
            ].filter(Boolean).join(" | "))}
          </div>
        </div>
      </div>
    `;
  }

  function buildFooterHtml(d, pageNum = 1, totalPages = 1, rightTitleOverride = null) {
    return `
      <div class="acd-a4-footer">
        <div class="acd-sig-grid">
          <div class="acd-sig-block">
            ${d.leftSigImg ? `<img src="${esc(d.leftSigImg)}" class="acd-sig-img" alt="Sign">` : `<div style="height:24px"></div>`}
            <div class="acd-sig-line">${esc(d.leftSigName || "Authorized Staff")}</div>
            <div class="acd-sig-sub">${esc(d.leftSigQual || "")}</div>
          </div>
          <div class="acd-footer-center">
            <div>*** End of Page ${pageNum} of ${totalPages} ***</div>
            <div style="font-size:8.5px;color:#64748b">Scan QR to Verify Authenticity</div>
          </div>
          <div class="acd-sig-block">
            ${d.rightSigImg ? `<img src="${esc(d.rightSigImg)}" class="acd-sig-img" alt="Sign">` : `<div style="height:24px"></div>`}
            <div class="acd-sig-line">${esc(rightTitleOverride || d.rightSigName || "Consultant / Pathologist")}</div>
            <div class="acd-sig-sub">${esc(d.rightSigQual || "")}</div>
          </div>
        </div>
        <div class="acd-footer-note">
          <span>${esc(d.footerNote || "")}</span>
          <span>Printed: ${esc(new Date().toLocaleString("en-IN"))}</span>
        </div>
      </div>
    `;
  }

  function ensureOverlay() {
    let overlay = document.getElementById("acdPrintOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "acdPrintOverlay";
      overlay.className = "hidden";
      overlay.innerHTML = `
        <div class="acd-print-toolbar">
          <div class="acd-print-toolbar-title" id="acdPrintTitle">🖨️ A4 Print Preview</div>
          <div class="acd-print-toolbar-actions">
            <button type="button" class="acd-btn-print primary" id="acdOverlayPrintBtn">🖨️ Print A4</button>
            <button type="button" class="acd-btn-print pdf" id="acdOverlayPdfBtn">📄 Download PDF</button>
            <button type="button" class="acd-btn-print whatsapp" id="acdOverlayWaBtn">📲 Send WhatsApp</button>
            <button type="button" class="acd-btn-print close" id="acdOverlayCloseBtn">✕ Close</button>
          </div>
        </div>
        <div class="acd-print-viewport" id="acdPrintViewport"></div>
      `;
      document.body.appendChild(overlay);
      document.getElementById("acdOverlayCloseBtn").onclick = () => overlay.classList.add("hidden");
      document.getElementById("acdOverlayPrintBtn").onclick = () => window.print();
    }
    return overlay;
  }

  async function downloadOverlayAsPdf(filename = "Document.pdf") {
    const vp = document.getElementById("acdPrintViewport");
    if (!vp) return;
    if (!window.html2pdf) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
        s.onload = resolve;
        s.onerror = () => reject(new Error("Could not load PDF generator."));
        document.head.appendChild(s);
      });
    }
    const pages = [...vp.querySelectorAll(".acd-a4-page")];
    if (!pages.length) return;
    await window.html2pdf()
      .set({
        margin: 0,
        filename,
        image: { type: "jpeg", quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
      })
      .from(pages.length === 1 ? pages[0] : vp)
      .save();
  }

  function renderCodesOnPages(viewport, qrText, barcodeText) {
    viewport.querySelectorAll(".acd-qr-box").forEach(box => {
      box.innerHTML = "";
      if (window.QRCode) {
        try {
          new window.QRCode(box, {
            text: qrText,
            width: 58,
            height: 58,
            correctLevel: window.QRCode.CorrectLevel.M
          });
        } catch (e) {
          box.innerHTML = `<span style="font-size:8px;text-align:center">VERIFIED</span>`;
        }
      }
    });

    viewport.querySelectorAll(".acd-barcode-box").forEach(box => {
      if (window.JsBarcode) {
        try {
          const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          box.innerHTML = "";
          box.appendChild(svg);
          window.JsBarcode(svg, barcodeText, {
            format: "CODE128",
            width: 1.2,
            height: 24,
            displayValue: false,
            margin: 0
          });
        } catch (e) {
          box.innerHTML = `<div class="acd-barcode-fallback">${esc(barcodeText)}</div>`;
        }
      } else {
        box.innerHTML = `<div class="acd-barcode-fallback">${esc(barcodeText)}</div>`;
      }
    });
  }

  function buildPatientMetaBlock(d, meta) {
    const boxCls = d.patientBoxStyle === "lines" ? "style-lines" : d.patientBoxStyle === "clean" ? "style-clean" : "";
    return `
      <div class="acd-patient-box ${boxCls}">
        <div class="acd-patient-col">
          <div class="acd-patient-row"><b>Patient Name:</b><span><strong>${esc(meta.patientName)}</strong></span></div>
          <div class="acd-patient-row"><b>Age / Gender:</b><span>${esc(meta.ageGender)}</span></div>
          ${meta.mobile ? `<div class="acd-patient-row"><b>Mobile:</b><span>${esc(meta.mobile)}</span></div>` : ""}
          ${d.showAddress !== false && meta.address ? `<div class="acd-patient-row"><b>Address:</b><span>${esc(meta.address)}</span></div>` : ""}
        </div>
        <div class="acd-patient-col">
          <div class="acd-patient-row"><b>UHID / Reg ID:</b><span><strong>${esc(meta.uhid)}</strong></span></div>
          <div class="acd-patient-row"><b>Date:</b><span>${esc(meta.date)}</span></div>
          <div class="acd-patient-row"><b>Doctor / Dept:</b><span>${esc(meta.doctor)}</span></div>
          ${d.showSampleType !== false && meta.extraLabel ? `<div class="acd-patient-row"><b>${esc(meta.extraKey || "Sample / Mode")}:</b><span>${esc(meta.extraLabel)}</span></div>` : ""}
          <div class="acd-barcode-box"></div>
        </div>
        ${d.showQr !== false ? `<div class="acd-qr-box"></div>` : ""}
      </div>
    `;
  }

  /* ==========================================================================
     1. COMBINED PATHOLOGY LAB A4 REPORT (AUTO PAGINATION + WIDAL MATRIX)
     ========================================================================== */
  function openCombinedA4Print(report, opts = {}) {
    const d = loadReportDesign(opts.labId, opts.lab);
    const p = report.patient || {};
    const fullName = [p.title, p.patient_name].filter(Boolean).join(" ") || "Walk-in Patient";
    const uhid = p.uhid || String(report.id || "").slice(0, 10).toUpperCase();
    const verifyUrl = `${window.location.origin}/verify.html?token=${encodeURIComponent(report.id || uhid)}`;

    const metaHtml = buildPatientMetaBlock(d, {
      patientName: fullName,
      ageGender: `${p.age ?? "-"} ${p.age_unit || "Y"} / ${p.gender || "-"}`,
      mobile: p.mobile || "",
      address: p.address || "",
      uhid: uhid,
      date: report.order_date || "",
      doctor: report.ref_doctor || "Self",
      extraKey: "Sample Type",
      extraLabel: p.sample_type || "Standard"
    });

    const bannerHtml = d.showReportBanner !== false
      ? `<div class="acd-report-banner-title">LABORATORY INVESTIGATION REPORT ${report.is_verified ? "• VERIFIED" : ""}</div>`
      : "";

    // Flatten test blocks into chunks that fit comfortably on A4 (~22 rows per page)
    const testBlocks = [];
    const dilutions = ["1:20", "1:40", "1:80", "1:160", "1:320", "1:640"];
    const antigens = ["S. Typhi O", "S. Typhi H", "S. Para Typhi AH", "S. Para Typhi BH"];

    (report.tests || []).forEach(t => {
      const rows = (t.rows || []).filter(r => String(r.result_value ?? "").trim() !== "");
      if (!rows.length) return;

      const overall = rows.find(r => r.parameter_name === "Widal Test (Overall Result)");
      const isWidal = !!overall && rows.some(r => r.parameter_name.includes(" - 1:"));

      if (isWidal) {
        let matrixHtml = `
          <tr class="acd-test-group-header"><td colspan="5">${esc(t.test_name.toUpperCase())}</td></tr>
          <tr>
            <td><strong>Widal Overall Result</strong></td>
            <td colspan="4"><strong>${esc(overall.result_value)}</strong></td>
          </tr>
          <tr><td colspan="5">
            <table class="acd-widal-table">
              <thead><tr><th>Antigen</th>${dilutions.map(dl => `<th>${dl}</th>`).join("")}</tr></thead>
              <tbody>
                ${antigens.map(ant => `
                  <tr>
                    <td>${esc(ant)}</td>
                    ${dilutions.map(dl => {
                      const cell = rows.find(x => x.parameter_name === `${ant} - ${dl}`);
                      return `<td>${esc(cell?.result_value || "-")}</td>`;
                    }).join("")}
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </td></tr>
        `;
        testBlocks.push({ html: matrixHtml, weight: 8 });
        return;
      }

      let grp = `<tr class="acd-test-group-header"><td colspan="5">${esc(t.test_name.toUpperCase())}</td></tr>`;
      rows.forEach(r => {
        const fl = r.status_flag || "";
        const isAbn = fl === "Low" || fl === "High" || fl === "CRITICAL";
        grp += `
          <tr>
            <td>${esc(r.parameter_name)}</td>
            <td class="${isAbn ? "acd-res-abnormal" : "acd-res-normal"}">${esc(r.result_value)}</td>
            ${d.showUnit !== false ? `<td>${esc(r.unit || "-")}</td>` : ""}
            ${d.showRef !== false ? `<td>${esc(r.reference_range || "-")}</td>` : ""}
            ${d.showStatus !== false ? `<td class="${isAbn ? "acd-res-abnormal" : ""}">${esc(fl || "-")}</td>` : ""}
          </tr>
        `;
      });
      if (t.clinical_note) {
        grp += `<tr class="acd-clinical-note-row"><td colspan="5">Note: ${esc(t.clinical_note)}</td></tr>`;
      }
      testBlocks.push({ html: grp, weight: rows.length + 2 });
    });

    if (!testBlocks.length) {
      testBlocks.push({ html: `<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:18px">No filled test results available to print.</td></tr>`, weight: 2 });
    }

    // Paginate blocks across A4 pages
    const pagesChunks = [[]];
    let currentWeight = 0;
    testBlocks.forEach(blk => {
      if (currentWeight + blk.weight > 22 && pagesChunks[pagesChunks.length - 1].length > 0) {
        pagesChunks.push([blk.html]);
        currentWeight = blk.weight;
      } else {
        pagesChunks[pagesChunks.length - 1].push(blk.html);
        currentWeight += blk.weight;
      }
    });

    const overlay = ensureOverlay();
    const vp = document.getElementById("acdPrintViewport");
    document.getElementById("acdPrintTitle").textContent = `🖨️ Combined A4 Lab Report — ${fullName} (${pagesChunks.length} Page)`;

    const tableHead = `
      <thead>
        <tr>
          <th style="width:34%">Investigation / Parameter</th>
          <th style="width:18%">Result</th>
          ${d.showUnit !== false ? `<th style="width:12%">Unit</th>` : ""}
          ${d.showRef !== false ? `<th style="width:24%">Reference Range</th>` : ""}
          ${d.showStatus !== false ? `<th style="width:12%">Flag</th>` : ""}
        </tr>
      </thead>
    `;

    vp.innerHTML = pagesChunks.map((chunk, idx) => `
      <div class="acd-a4-page">
        <div class="acd-a4-top">
          ${buildHeaderHtml(d)}
          ${metaHtml}
          ${bannerHtml}
        </div>
        <div class="acd-a4-body">
          <table class="acd-report-table">
            ${tableHead}
            <tbody>${chunk.join("")}</tbody>
          </table>
        </div>
        ${buildFooterHtml(d, idx + 1, pagesChunks.length)}
      </div>
    `).join("");

    vp.querySelectorAll(".acd-a4-page").forEach(el => applyDesignCssVars(el, d));
    renderCodesOnPages(vp, verifyUrl, uhid);

    document.getElementById("acdOverlayPdfBtn").onclick = () =>
      downloadOverlayAsPdf(`${fullName.replace(/[^a-zA-Z0-9_-]+/g, "_")}_Lab_Report.pdf`);
    document.getElementById("acdOverlayWaBtn").onclick = () =>
      shareReportOnWhatsApp(report, opts.labId, opts.lab, document.getElementById("acdOverlayWaBtn"));

    overlay.classList.remove("hidden");
  }

  /* ==========================================================================
     2. HOSPITAL OPD PRESCRIPTION & RECEIPT A4 SLIP
     ========================================================================== */
  function openOpdSlipPrint(opd, opts = {}) {
    const d = loadReportDesign(opts.labId, opts.lab);
    const uhid = opd.uhid || "UHID-" + String(opd.id || "").slice(0, 6).toUpperCase();
    const verifyUrl = `${window.location.origin}/verify.html?token=${encodeURIComponent(uhid)}`;

    const metaHtml = buildPatientMetaBlock(d, {
      patientName: opd.patient_name || "Patient",
      ageGender: `${opd.age ?? "-"} ${opd.age_unit || "Y"} / ${opd.gender || "-"}`,
      mobile: opd.mobile || "",
      address: opd.address || "",
      uhid: `${uhid} (Token #${opd.token_no || 1})`,
      date: opd.visit_date || "",
      doctor: `${opd.doctor_name || "Doctor"} (${opd.department || "OPD"})`,
      extraKey: "Vitals / BP",
      extraLabel: opd.bp_pulse || "Recorded at Desk"
    });

    const overlay = ensureOverlay();
    const vp = document.getElementById("acdPrintViewport");
    document.getElementById("acdPrintTitle").textContent = `🩺 OPD Prescription & Receipt — ${opd.patient_name}`;

    vp.innerHTML = `
      <div class="acd-a4-page">
        <div class="acd-a4-top">
          ${buildHeaderHtml(d)}
          ${metaHtml}
          <div class="acd-report-banner-title">OUT-PATIENT (OPD) CONSULTATION SLIP &amp; RECEIPT</div>
        </div>
        <div class="acd-a4-body" style="display:flex;flex-direction:column;justify-content:space-between;padding-top:8px">
          <div>
            <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px;margin-bottom:10px;background:#f8fafc">
              <strong style="color:${esc(d.accentColor)};font-size:12px">Chief Complaints / Symptoms:</strong>
              <p style="margin:5px 0 0;font-size:12px;white-space:pre-line">${esc(opd.symptoms || "Routine Consultation")}</p>
            </div>
            <div style="border:1.5px solid #94a3b8;border-radius:6px;padding:12px;min-height:115mm">
              <strong style="color:${esc(d.accentColor)};font-size:14px">℞ Clinical Advice, Medicines &amp; Investigations:</strong>
              <p style="margin:8px 0 0;font-size:12.5px;line-height:1.65;white-space:pre-line">${esc(opd.prescription_notes || "")}</p>
            </div>
          </div>
          <table class="acd-report-table" style="margin-top:10px">
            <thead><tr><th>Consultation Fee</th><th>Discount</th><th>Paid (${esc(opd.payment_mode || "Cash")})</th><th>Balance Due</th></tr></thead>
            <tbody>
              <tr>
                <td><strong>₹${Number(opd.fee_amount || 0)}</strong></td>
                <td>₹${Number(opd.discount_amount || 0)}</td>
                <td style="color:#15803d"><strong>₹${Number(opd.paid_amount || 0)}</strong></td>
                <td style="color:#b91c1c"><strong>₹${Number(opd.due_amount || 0)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        ${buildFooterHtml(d, 1, 1, opd.doctor_name || d.rightSigName)}
      </div>
    `;

    vp.querySelectorAll(".acd-a4-page").forEach(el => applyDesignCssVars(el, d));
    renderCodesOnPages(vp, verifyUrl, uhid);
    document.getElementById("acdOverlayPdfBtn").onclick = () =>
      downloadOverlayAsPdf(`${(opd.patient_name || "OPD").replace(/[^a-zA-Z0-9_-]+/g, "_")}_OPD_Slip.pdf`);
    document.getElementById("acdOverlayWaBtn").onclick = () =>
      shareTextOnWhatsApp(
        opd.mobile,
        `*${d.labName}*\nOPD Receipt & Prescription\nPatient: ${opd.patient_name}\nUHID: ${uhid} | Token: #${opd.token_no || 1}\nDoctor: ${opd.doctor_name}\nPaid: ₹${opd.paid_amount} | Due: ₹${opd.due_amount}\nAdvice: ${opd.prescription_notes || "Follow doctor instructions"}`,
        opts.labId,
        opts.lab
      );
    overlay.classList.remove("hidden");
  }

  /* ==========================================================================
     3. HOSPITAL SURGERY / DELIVERY DISCHARGE SUMMARY & FINAL BILL A4
     ========================================================================== */
  function openSurgeryBillPrint(surg, opts = {}) {
    const d = loadReportDesign(opts.labId, opts.lab);
    const uhid = surg.uhid || "IPD-" + String(surg.id || "").slice(0, 6).toUpperCase();
    const netBill = Math.max(0, Number(surg.package_amount || 0) - Number(surg.discount_amount || 0));

    const metaHtml = buildPatientMetaBlock(d, {
      patientName: surg.patient_name || "Patient",
      ageGender: `${surg.age ?? "-"} Y / ${surg.gender || "-"}`,
      mobile: surg.mobile || "",
      address: surg.address || "",
      uhid: uhid,
      date: `${surg.admission_date || ""} to ${surg.discharge_date || "Continuing"}`,
      doctor: surg.surgeon_name || "Consultant Surgeon",
      extraKey: "Case Category",
      extraLabel: `${surg.case_type || "Surgery"} (${surg.status || "Admitted"})`
    });

    const overlay = ensureOverlay();
    const vp = document.getElementById("acdPrintViewport");
    document.getElementById("acdPrintTitle").textContent = `🏥 Discharge Summary & Final Bill — ${surg.patient_name}`;

    vp.innerHTML = `
      <div class="acd-a4-page">
        <div class="acd-a4-top">
          ${buildHeaderHtml(d)}
          ${metaHtml}
          <div class="acd-report-banner-title">DISCHARGE SUMMARY &amp; HOSPITAL INDOOR BILL</div>
        </div>
        <div class="acd-a4-body" style="padding-top:8px">
          <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px;margin-bottom:10px;background:#f8fafc">
            <div><strong>Procedure / Operation Performed:</strong> ${esc(surg.procedure_name)}</div>
            <div style="margin-top:4px"><strong>Operating Surgeon:</strong> ${esc(surg.surgeon_name || "-")} &nbsp;|&nbsp; <strong>Anesthetist:</strong> ${esc(surg.anesthetist_name || "-")}</div>
          </div>

          <div style="border:1px solid #94a3b8;border-radius:6px;padding:10px;min-height:65mm;margin-bottom:12px">
            <strong style="color:${esc(d.accentColor)}">Clinical Course, Operative Findings &amp; Discharge Advice:</strong>
            <p style="margin:6px 0 0;font-size:12px;line-height:1.6;white-space:pre-line">${esc(surg.discharge_notes || "Patient operated/managed safely. Condition stable at discharge. Follow-up after 7 days.")}</p>
          </div>

          <table class="acd-report-table">
            <thead><tr><th>Billing Particulars</th><th style="text-align:right">Amount (₹)</th></tr></thead>
            <tbody>
              <tr><td>Hospital &amp; OT Package Charges (${esc(surg.procedure_name)})</td><td style="text-align:right">₹${Number(surg.package_amount || 0).toLocaleString("en-IN")}</td></tr>
              <tr><td>Less: Concession / Discount</td><td style="text-align:right">- ₹${Number(surg.discount_amount || 0).toLocaleString("en-IN")}</td></tr>
              <tr class="acd-test-group-header"><td>Net Payable Hospital Bill</td><td style="text-align:right">₹${netBill.toLocaleString("en-IN")}</td></tr>
              <tr><td>Total Amount Paid (${esc(surg.payment_mode || "Cash")})</td><td style="text-align:right;color:#15803d"><strong>₹${Number(surg.paid_amount || 0).toLocaleString("en-IN")}</strong></td></tr>
              <tr><td>Balance Due Amount</td><td style="text-align:right;color:#b91c1c"><strong>₹${Number(surg.due_amount || 0).toLocaleString("en-IN")}</strong></td></tr>
            </tbody>
          </table>
        </div>
        ${buildFooterHtml(d, 1, 1, surg.surgeon_name || d.rightSigName)}
      </div>
    `;

    vp.querySelectorAll(".acd-a4-page").forEach(el => applyDesignCssVars(el, d));
    renderCodesOnPages(vp, `${window.location.origin}/verify.html?token=${encodeURIComponent(uhid)}`, uhid);
    document.getElementById("acdOverlayPdfBtn").onclick = () =>
      downloadOverlayAsPdf(`${(surg.patient_name || "Discharge").replace(/[^a-zA-Z0-9_-]+/g, "_")}_Discharge_Bill.pdf`);
    document.getElementById("acdOverlayWaBtn").onclick = () =>
      shareTextOnWhatsApp(
        surg.mobile,
        `*${d.labName}*\nHospital Discharge & Final Bill\nPatient: ${surg.patient_name} (${uhid})\nProcedure: ${surg.procedure_name}\nNet Bill: ₹${netBill} | Paid: ₹${surg.paid_amount} | Due: ₹${surg.due_amount}`,
        opts.labId,
        opts.lab
      );
    overlay.classList.remove("hidden");
  }

  /* ==========================================================================
     4. CP / DOCTOR COMMISSION PAYOUT VOUCHER PRINT
     ========================================================================== */
  function openCpVoucherPrint(voucher, opts = {}) {
    const d = loadReportDesign(opts.labId, opts.lab);
    const overlay = ensureOverlay();
    const vp = document.getElementById("acdPrintViewport");
    document.getElementById("acdPrintTitle").textContent = `🧾 CP Payout Voucher — ${voucher.cp_name}`;

    vp.innerHTML = `
      <div class="acd-a4-page" style="height:148mm;min-height:148mm;max-height:148mm">
        <div class="acd-a4-top">
          ${buildHeaderHtml(d)}
          <div class="acd-report-banner-title">REFERRAL / CP COMMISSION PAYMENT VOUCHER</div>
        </div>
        <div class="acd-a4-body" style="padding-top:10px">
          <table class="acd-report-table">
            <tbody>
              <tr><td><strong>Voucher No:</strong></td><td>${esc(voucher.voucher_no || "VCH-" + Date.now())}</td><td><strong>Date:</strong></td><td>${esc(voucher.entry_date || "")}</td></tr>
              <tr><td><strong>Paid To (CP / Doctor):</strong></td><td><strong>${esc(voucher.cp_name)}</strong></td><td><strong>Payment Mode:</strong></td><td>${esc(voucher.payment_mode || "Cash")}</td></tr>
              <tr><td><strong>Amount Paid:</strong></td><td colspan="3" style="font-size:15px;color:#15803d"><strong>₹${Number(voucher.paid_amount || 0).toLocaleString("en-IN")}/-</strong></td></tr>
              <tr><td><strong>Remarks / Reference:</strong></td><td colspan="3">${esc(voucher.notes || "Referral Commission Settlement")}</td></tr>
            </tbody>
          </table>
        </div>
        ${buildFooterHtml(d, 1, 1, "Receiver / CP Signature")}
      </div>
    `;
    vp.querySelectorAll(".acd-a4-page").forEach(el => applyDesignCssVars(el, d));
    document.getElementById("acdOverlayPdfBtn").onclick = () => downloadOverlayAsPdf(`CP_Voucher_${voucher.cp_name}.pdf`);
    overlay.classList.remove("hidden");
  }

  /* ==========================================================================
     5. DIRECT CLOUD WHATSAPP API + LINK FALLBACK
     ========================================================================== */
  async function shareTextOnWhatsApp(mobile, textMessage, labId, lab = null, btnEl = null) {
    const cleanPhone = String(mobile || "").replace(/\D/g, "");
    const phoneWithCode = cleanPhone.length === 10 ? "91" + cleanPhone : cleanPhone;
    if (!phoneWithCode) {
      alert("Patient mobile number is missing!");
      return;
    }

    const d = loadReportDesign(labId, lab);
    if (d.waDeliveryMode === "cloud_api" && d.waCloudUrl && d.waCloudToken) {
      if (btnEl) { btnEl.disabled = true; btnEl.textContent = "⏳ Sending API..."; }
      try {
        const res = await fetch(d.waCloudUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + d.waCloudToken
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: phoneWithCode,
            type: "text",
            text: { body: textMessage }
          })
        });
        if (!res.ok) throw new Error("Cloud API HTTP " + res.status);
        if (window.acdNotify) window.acdNotify("✓ WhatsApp message sent directly via Cloud API!");
        return;
      } catch (err) {
        console.warn("Cloud API fallback to wa.me:", err);
      } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = "📲 Send WhatsApp"; }
      }
    }

    const waUrl = `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(textMessage)}`;
    window.open(waUrl, "_blank");
  }

  async function shareReportOnWhatsApp(report, labId, lab = null, btnEl = null) {
    const d = loadReportDesign(labId, lab);
    const p = report.patient || {};
    const verifyUrl = `${window.location.origin}/verify.html?token=${encodeURIComponent(report.id || "")}`;
    const testNames = (report.tests || []).map(t => t.test_name).join(", ");
    const bill = report.billing || {};

    const msg = [
      `*${d.labName}*`,
      `Hello *${p.patient_name || "Patient"}*, your Diagnostic Report is ready.`,
      `Tests: ${testNames || "Pathology Investigation"}`,
      `Date: ${report.order_date || ""}`,
      bill.total ? `Bill: ₹${bill.total} | Paid: ₹${bill.paid || 0} | Due: ₹${bill.due || 0}` : "",
      `Download / Verify Digital Report PDF:`,
      verifyUrl
    ].filter(Boolean).join("\n");

    await shareTextOnWhatsApp(p.mobile, msg, labId, lab, btnEl);
  }

  window.ACDPrintModule = Object.freeze({
    loadReportDesign,
    saveReportDesign,
    syncReportDesignFromCloud,
    openCombinedA4Print,
    openOpdSlipPrint,
    openSurgeryBillPrint,
    openCpVoucherPrint,
    shareReportOnWhatsApp,
    shareTextOnWhatsApp
  });
})();
