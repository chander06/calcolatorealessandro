pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let parsedData = { nettoBuste: null, totaleF24: null, numDipendenti: null, dipendenti: [] };

function switchTab(tab) {
    document.querySelectorAll('.tab').forEach((t, i) => {
        t.classList.toggle('active', (i === 0 && tab === 'upload') || (i === 1 && tab === 'manual'));
    });
    document.getElementById('tab-upload').classList.toggle('active', tab === 'upload');
    document.getElementById('tab-manual').classList.toggle('active', tab === 'manual');
}

function dragOver(e, zoneId) {
    e.preventDefault();
    document.getElementById(zoneId).classList.add('drag-over');
}

function dragLeave(e, zoneId) {
    document.getElementById(zoneId).classList.remove('drag-over');
}

function dropFile(e, inputId, zoneId, listId, parsedId, statusId) {
    e.preventDefault();
    document.getElementById(zoneId).classList.remove('drag-over');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        const input = document.getElementById(inputId);
        const dt = new DataTransfer();
        for (let f of files) dt.items.add(f);
        input.files = dt.files;
        const type = inputId === 'file-buste' ? 'buste' : 'f24';
        handleFile(input, listId, parsedId, statusId, type);
    }
}

function handleFile(input, listId, parsedId, statusId, type) {
    const list = document.getElementById(listId);
    const status = document.getElementById(statusId);
    list.innerHTML = '';
    for (let f of input.files) {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke-width="2">
        <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
      </svg>
      ${f.name}
      <button class="remove" onclick="this.parentElement.remove()">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" width="12" height="12">
          <path d="M6 18L18 6M6 6l12 12"/>
        </svg>
      </button>`;
        list.appendChild(item);
        status.style.display = 'flex';
        parsePDF(f, type, parsedId, statusId);
    }
}

async function parsePDF(file, type, parsedId, statusId) {
    const parsedEl = document.getElementById(parsedId);
    const statusEl = document.getElementById(statusId);
    try {
        const ab = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: ab }).promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const tc = await page.getTextContent();
            fullText += tc.items.map(s => s.str).join(' ') + '\n';
        }
        statusEl.style.display = 'none';
        if (type === 'buste') {
            extractBuste(fullText, parsedId);
        } else {
            extractF24(fullText, parsedId);
        }
    } catch (e) {
        statusEl.style.display = 'none';
        parsedEl.style.display = 'block';
        parsedEl.innerHTML = '⚠️ Impossibile leggere il PDF. Inserisci i dati manualmente nella scheda "Inserimento manuale".';
    }
}

function extractBuste(text, parsedId) {
    const parsedEl = document.getElementById(parsedId);
    let totalNetto = 0;
    let numDip = 0;

    const nettoMatches = text.matchAll(/RETRIBUZIONE NETTA[\s\S]{0,50}?(\d{1,4}[,.]\d{2})/gi);
    for (const m of nettoMatches) {
        const val = parseFloat(m[1].replace(',', '.'));
        if (val > 50 && val < 10000) { totalNetto += val; numDip++; }
    }

    const totMatch = text.match(/TOTALE NETTO BUSTA PAGA[\s\S]{0,30}?(\d{1,4}[.,]\d{2,3})/i);
    if (totMatch) totalNetto = parseFloat(totMatch[1].replace(',', '.'));

    const dipMatch = text.match(/(\d+)\s*LAVORATORI/i);
    if (dipMatch) numDip = parseInt(dipMatch[1]);

    if (totalNetto > 0) {
        parsedData.nettoBuste = totalNetto;
        if (numDip > 0) parsedData.numDipendenti = numDip;
        parsedEl.style.display = 'block';
        parsedEl.innerHTML = `✅ Dati estratti: <strong>Totale netto buste: €${totalNetto.toFixed(2)}</strong>${numDip > 0 ? ` · <strong>${numDip} dipendenti</strong>` : ''}`;
    } else {
        parsedEl.style.display = 'block';
        parsedEl.innerHTML = '📄 File caricato. Per un\'analisi precisa usa la scheda "Inserimento manuale".';
    }
}

function extractF24(text, parsedId) {
    const parsedEl = document.getElementById(parsedId);
    let totF24 = 0;

    const saldoMatch = text.match(/SALDO FINALE[\s\S]{0,50}?(\d{1,5}[.,]\d{2})/i);
    if (saldoMatch) totF24 = parseFloat(saldoMatch[1].replace(',', '.'));

    const euroMatch = text.match(/EURO\s*[\+\-]?\s*(\d{1,5}[,.]?\d{0,2})/i);
    if (euroMatch && totF24 === 0) totF24 = parseFloat(euroMatch[1].replace(',', '.'));

    const totMatch = text.match(/(\d{5,6})\s*(?:VERSAMENTO|FIRMA|$)/i);
    if (totMatch && totF24 === 0) {
        const raw = totMatch[1];
        totF24 = parseFloat(raw.slice(0, -2) + '.' + raw.slice(-2));
    }

    if (totF24 > 0) {
        parsedData.totaleF24 = totF24;
        parsedEl.style.display = 'block';
        parsedEl.innerHTML = `✅ F24 estratto: <strong>Totale versamento: €${totF24.toFixed(2)}</strong>`;
    } else {
        parsedEl.style.display = 'block';
        parsedEl.innerHTML = '📄 F24 caricato. Inserisci il saldo finale manualmente se necessario.';
    }
}

function addWorker() {
    const list = document.getElementById('workers-list');
    const row = document.createElement('div');
    row.className = 'worker-row';
    row.innerHTML = `
    <input type="text" placeholder="Nome cognome">
    <input type="text" placeholder="Mansione">
    <input type="number" placeholder="Netto €">
    <button class="btn-remove-worker" onclick="removeWorker(this)">
      <svg viewBox="0 0 24 24" fill="none" stroke-width="2">
        <path d="M6 18L18 6M6 6l12 12"/>
      </svg>
    </button>`;
    list.appendChild(row);
}

function removeWorker(btn) {
    btn.closest('.worker-row').remove();
}

function fmt(n) {
    return '€ ' + n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function calcolaRisparmio() {
    const activeTab = document.getElementById('tab-upload').classList.contains('active') ? 'upload' : 'manual';

    let nettoBuste, totaleF24, consulente, costoExt, numDip, dipendenti = [];

    if (activeTab === 'upload') {
        nettoBuste = parsedData.nettoBuste || 2674;
        totaleF24 = parsedData.totaleF24 || 916.53;
        consulente = parseFloat(document.getElementById('u-consulente').value) || 280;
        costoExt = parseFloat(document.getElementById('u-costo-ext').value) || 400;
        numDip = parsedData.numDipendenti || 7;
    } else {
        nettoBuste = parseFloat(document.getElementById('m-netto').value) || 0;
        totaleF24 = parseFloat(document.getElementById('m-f24').value) || 0;
        consulente = parseFloat(document.getElementById('m-consulente').value) || 280;
        costoExt = parseFloat(document.getElementById('m-costo-ext').value) || 400;
        const rows = document.querySelectorAll('#workers-list .worker-row');
        rows.forEach((r, i) => {
            const inputs = r.querySelectorAll('input');
            const nome = inputs[0].value;
            const mansione = inputs[1].value;
            const netto = parseFloat(inputs[2].value) || 0;
            if (nome || netto) dipendenti.push({ n: i + 1, nome, mansione, netto });
        });
        numDip = dipendenti.length || 7;
        if (nettoBuste === 0) nettoBuste = dipendenti.reduce((a, d) => a + d.netto, 0);
    }

    const costoAttuale = nettoBuste + totaleF24 + consulente;
    const imponibileExt = costoExt * numDip;
    const ivaExt = imponibileExt * 0.22;
    const totaleExt = imponibileExt + ivaExt;
    const risparmiMensile = costoAttuale - imponibileExt;
    const risparmiAnnuale = risparmiMensile * 12;

    document.getElementById('risultati').style.display = 'block';
    document.getElementById('risultati').scrollIntoView({ behavior: 'smooth', block: 'start' });

    document.getElementById('kpi-attuale').textContent = fmt(costoAttuale);
    document.getElementById('kpi-esterno').textContent = fmt(imponibileExt);

    document.getElementById('kpi-risparmio').textContent = fmt(Math.abs(risparmiMensile));
    document.getElementById('kpi-risparmio-sub').textContent = risparmiMensile >= 0
        ? `risparmio mensile · €${Math.abs(risparmiAnnuale).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} annui`
        : `costo aggiuntivo mensile`;

    const banner = document.getElementById('banner-risparmio');
    if (risparmiMensile >= 0) {
        banner.innerHTML = `<div class="risparmio-banner">
      <div class="small">Risparmio potenziale annuale</div>
      <div class="big">${fmt(risparmiAnnuale)}</div>
      <div class="sub">Scegliendo l'esternalizzazione risparmi ${fmt(risparmiMensile)} ogni mese</div>
    </div>`;
    } else {
        banner.innerHTML = `<div class="risparmio-banner negativo">
      <div class="small">Costo aggiuntivo annuale</div>
      <div class="big">${fmt(Math.abs(risparmiAnnuale))}</div>
      <div class="sub">In questo scenario l'esternalizzazione costa di più</div>
    </div>`;
    }

    const max = Math.max(costoAttuale, imponibileExt);
    document.getElementById('bar-label-attuale').textContent = fmt(costoAttuale);
    document.getElementById('bar-label-esterno').textContent = fmt(imponibileExt);
    setTimeout(() => {
        document.getElementById('bar-attuale').style.width = (costoAttuale / max * 100) + '%';
        document.getElementById('bar-esterno').style.width = (imponibileExt / max * 100) + '%';
    }, 100);

    const tbody = document.getElementById('tbody-dettaglio');
    tbody.innerHTML = `
    <tr><td>Totale netto buste paga</td><td style="text-align:right">${fmt(nettoBuste)}</td></tr>
    <tr><td>Totale Modello F24 (imposte + contributi)</td><td style="text-align:right">${fmt(totaleF24)}</td></tr>
    <tr><td>Costo consulente del lavoro</td><td style="text-align:right">${fmt(consulente)}</td></tr>
    <tr class="td-totale"><td><strong>Totale costo mensile (Scenario A)</strong></td><td style="text-align:right"><strong>${fmt(costoAttuale)}</strong></td></tr>
    <tr><td colspan="2" style="height:12px;border:none;"></td></tr>
    <tr><td>Esternalizzazione: ${numDip} dip. × ${fmt(costoExt)}</td><td style="text-align:right">${fmt(imponibileExt)}</td></tr>
    <tr><td>IVA 22% (interamente detraibile)</td><td style="text-align:right">${fmt(ivaExt)}</td></tr>
    <tr class="td-totale"><td><strong>Totale fattura mensile (Scenario B)</strong></td><td style="text-align:right"><strong>${fmt(totaleExt)}</strong></td></tr>
    <tr><td colspan="2" style="height:12px;border:none;"></td></tr>
    <tr class="td-totale"><td><strong>Differenziale mensile (A − B imponibile)</strong></td><td style="text-align:right; color:${risparmiMensile >= 0 ? '#1D9E75' : '#D85A30'}"><strong>${risparmiMensile >= 0 ? '+ ' : ''}${fmt(risparmiMensile)}</strong></td></tr>
    <tr class="td-totale"><td><strong>Differenziale annuale (× 12)</strong></td><td style="text-align:right; color:${risparmiAnnuale >= 0 ? '#1D9E75' : '#D85A30'}"><strong>${risparmiAnnuale >= 0 ? '+ ' : ''}${fmt(risparmiAnnuale)}</strong></td></tr>
  `;

    if (dipendenti.length > 0) {
        document.getElementById('tabella-dipendenti').style.display = 'block';
        const tbodyDip = document.getElementById('tbody-dipendenti');
        tbodyDip.innerHTML = dipendenti.map(d =>
            `<tr><td>${d.n}</td><td>${d.nome || '—'}</td><td>${d.mansione || '—'}</td><td style="text-align:right">${fmt(d.netto)}</td></tr>`
        ).join('');
    }
}
