// Client-side certificate unlock, generation and verification storage
// Configuration: set your issuer link (Google profile or Drive folder) here
// Replace the example URL below with your real Google account link.
const ISSUER_URL = 'https://profiles.google.com/your-google-id-or-drive-folder';

(function(){
    // helpers
    function qs(id){ return document.getElementById(id); }

    function makeId(){ return 'CB-' + Date.now(); }

    function showMessage(msg){ alert(msg); }

    // render locked preview state
    const preview = qs('certificatePreview');

    // handle unlock form
    const form = qs('unlockForm');
    if(form){
        form.addEventListener('submit', function(e){
            e.preventDefault();
            const name = qs('studentName').value.trim().slice(0,80);
            const start = qs('startDate').value;
            const end = qs('endDate').value;
            const txn = qs('txnId').value.trim();
            if(!name||!start||!end||!txn){ showMessage('Please fill all fields'); return; }

            // basic txn format validation (alphanumeric and hyphens, 6-50 chars)
            if(!/^[A-Za-z0-9\-]{6,50}$/.test(txn)){
                showMessage('Invalid transaction ID format. Enter the reference from your payment (6-50 characters).');
                return;
            }

            // send request to the Python backend for verification and issuance
            fetch('http://localhost:8001/api/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name,
                    start_date: start,
                    end_date: end,
                    payment_ref: txn
                })
            })
            .then(function(res){ return res.json(); })
            .then(function(data){
                if(!data.ok){
                    showMessage(data.error || 'Certificate issuance failed.');
                    return;
                }

                const certId = data.certificate_id;
                const maskedTxn = txn.length > 6 ? '****' + txn.slice(-6) : txn;
                const cert = { id: certId, name:name, start:start, end:end, txnMasked:maskedTxn, issued: new Date().toISOString() };
                const list = JSON.parse(localStorage.getItem('cbc_certificates')||'[]');
                list.push(cert);
                localStorage.setItem('cbc_certificates', JSON.stringify(list));

                // mark preview unlocked
                preview.classList.remove('locked');
                // show download link
                generateAndOfferDownload(cert);
                showMessage('Certificate issued successfully from the Python server.');
            })
            .catch(function(){ showMessage('Could not reach the Python server. Make sure it is running on localhost:8001.'); });
        });
    }

    // generate certificate as PDF using simple HTML -> canvas -> pdf flow
    function generateAndOfferDownload(cert){
        // create a temporary DOM element for certificate
        const wrap = document.createElement('div');
        wrap.style.width = '1200px';
        wrap.style.padding = '48px';
        wrap.style.background = 'white';
        wrap.style.color = '#0b1220';
        wrap.innerHTML = certificateHtml(cert);

        document.body.appendChild(wrap);

        // use html2canvas + jsPDF if available
        if(window.html2canvas && window.jspdf){
            html2canvas(wrap, {scale:2}).then(function(canvas){
                const imgData = canvas.toDataURL('image/png');
                const pdf = new jspdf.jsPDF({orientation:'landscape'});
                const imgProps = pdf.getImageProperties(imgData);
                const pdfWidth = pdf.internal.pageSize.getWidth();
                const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
                pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
                pdf.save(cert.id + '-certificate.pdf');
                document.body.removeChild(wrap);
            }).catch(function(){ document.body.removeChild(wrap); showMessage('Download failed.'); });
        } else {
            document.body.removeChild(wrap);
            showMessage('Download libraries missing. Open the site with internet to use PDF download.');
        }
    }

    function certificateHtml(cert){
        // QR code links to verify.html?id=cert.id
        const verifyUrl = location.origin + location.pathname.replace(/index.html$|\/index.html$/,'') + 'verify.html?id=' + cert.id;
        // Include minimal styled certificate markup
        return `
            <div style="font-family: Arial, Helvetica, sans-serif; padding:40px;">
                <div style="text-align:center;">
                    <h1 style="letter-spacing:2px;">Code Bridge Community</h1>
                    <h2>Internship Certificate</h2>
                </div>
                <p>This is to certify that</p>
                <h2 style="margin-top:6px;">${escapeHtml(cert.name)}</h2>
                <p>has successfully completed a <strong>3 months internship</strong> at Code Bridge Community</p>
                <p>Duration: <strong>${formatDate(cert.start)} to ${formatDate(cert.end)}</strong></p>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:40px;">
                    <div>
                        <p>Certificate ID: <strong>${cert.id}</strong></p>
                        <p>Issued: ${formatDate(new Date().toISOString().split('T')[0])}</p>
                    </div>
                    <div id="qrPlace"></div>
                </div>
                <p style="margin-top:10px; font-size:12px; color:#666;">Verified via: ${verifyUrl}</p>
                <p style="margin-top:6px; font-size:12px; color:#666;">Issuer: <a href="${ISSUER_URL}" target="_blank" rel="noopener noreferrer">${ISSUER_URL}</a></p>
            </div>
        `;
    }

    function formatDate(d){ if(!d) return ''; const dt = new Date(d); return dt.toLocaleDateString(); }
    function escapeHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

    // expose generate to window for manual use
    window.cbc = { generateAndOfferDownload };

})();
