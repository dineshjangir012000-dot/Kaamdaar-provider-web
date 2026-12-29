function formatDocumentName(type = "") {
  return String(type)
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function DocumentStatus({ status }) {
  const normalized = String(status || "PENDING").toUpperCase();

  const tone =
    normalized === "APPROVED"
      ? "success"
      : normalized === "REJECTED"
        ? "danger"
        : "warning";

  return <span className={`kp-status-pill ${tone}`}>{normalized}</span>;
}

function formatDate(date) {
  if (!date) return "Submission date unavailable";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Submission date unavailable";
  }

  return parsedDate.toLocaleDateString();
}

export function KycDocuments({ documents = [] }) {
  if (!Array.isArray(documents) || documents.length === 0) {
    return (
      <div className="kp-kyc-empty">
        <p>No KYC documents have been submitted yet.</p>
      </div>
    );
  }

  return (
    <div className="kp-kyc-document-grid">
      {documents.map((document, index) => {
        const documentUrl = document.document_url || document.url || null;

        const mimeType = document.mime_type || "";

        const isImage = mimeType.startsWith("image/");
        const isPdf = mimeType === "application/pdf";

        return (
          <article
            className="kp-kyc-document-card"
            key={document._id || document.document_id || index}
          >
            <div className="kp-kyc-card-header">
              <div className="kp-kyc-document-icon">
                {isImage ? "🖼️" : isPdf ? "📄" : "📁"}
              </div>

              <DocumentStatus status={document.status} />
            </div>

            <div className="kp-kyc-document-info">
              <h4>{formatDocumentName(document.document_type)}</h4>

              <p className="kp-kyc-filename">
                {document.original_filename || "Document"}
              </p>

              {mimeType && <p className="kp-kyc-file-type">{mimeType}</p>}
            </div>

            {documentUrl && isImage && (
              <div className="kp-kyc-preview">
                <img
                  src={documentUrl}
                  alt={formatDocumentName(document.document_type)}
                  loading="lazy"
                />
              </div>
            )}

            {documentUrl && isPdf && (
              <div className="kp-kyc-pdf-preview">
                <span>PDF Document</span>
              </div>
            )}

            {document.rejection_reason && (
              <div className="kp-kyc-rejection">
                <strong>Rejection reason</strong>
                <p>{document.rejection_reason}</p>
              </div>
            )}

            <div className="kp-kyc-card-footer">
              <span>{formatDate(document.submitted_at)}</span>

              {documentUrl ? (
                <a
                  href={documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kp-kyc-view-button"
                >
                  View document ↗
                </a>
              ) : (
                <span className="kp-kyc-no-url">Document URL unavailable</span>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
