import React, { useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  Upload,
  Search,
  Download,
  Trash2,
  Tag,
  Clock,
  Eye,
  CheckCircle2,
  X,
  HardDrive,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface } from '@/components/ui/Surface';
import { WorkspaceFile } from '@/types';

interface WorkspaceFilesViewProps {
  files: WorkspaceFile[];
  onUploadFile: (file: WorkspaceFile) => void;
  onDeleteFile: (fileId: string) => void;
  currentUserName: string;
}

export function WorkspaceFilesView({
  files,
  onUploadFile,
  onDeleteFile,
  currentUserName,
}: WorkspaceFilesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<WorkspaceFile | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const [fileName, setFileName] = useState('');
  const [fileCategory, setFileCategory] = useState<WorkspaceFile['category']>('DOCUMENT');
  const [relatedTag, setRelatedTag] = useState('');
  const [fileSizeKb, setFileSizeKb] = useState('450');

  const filteredFiles = files.filter((f) => {
    const matchesSearch =
      f.fileName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.uploadedBy.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (f.relatedEntityTag && f.relatedEntityTag.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = selectedCategory === 'ALL' || f.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const totalBytes = files.reduce((sum, f) => sum + f.fileSize, 0);
  const fiscalCount = files.filter((f) => f.category === 'FISCAL_RECEIPT').length;

  const triggerDownloadNotice = (name: string) => {
    setDownloadNotice(`Prepared "${name}" for download (browser preview mode — no server blob attached).`);
    setTimeout(() => setDownloadNotice(null), 4000);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileName.trim()) return;

    const newFile: WorkspaceFile = {
      id: `file_${Date.now()}`,
      fileName: fileName.trim(),
      fileSize: (parseInt(fileSizeKb) || 250) * 1024,
      mimeType:
        fileCategory === 'SPREADSHEET'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : fileCategory === 'IMAGE'
          ? 'image/png'
          : 'application/pdf',
      category: fileCategory,
      uploadedBy: currentUserName,
      uploadedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      relatedEntityTag: relatedTag.trim() || undefined,
    };

    onUploadFile(newFile);
    setIsUploadModalOpen(false);
    setFileName('');
    setRelatedTag('');
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'SPREADSHEET':
        return <FileSpreadsheet size={18} className="text-emerald-700" />;
      case 'IMAGE':
        return <ImageIcon size={18} className="text-[#E03616]" />;
      default:
        return <FileText size={18} className="text-[#141D2E]" />;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#0F172A]">Workspace Files &amp; Vault</h2>
          <p className="mt-0.5 text-[12.5px] text-[#64748B]">
            Indexed documents, fiscal eTIMS receipts, supplier contracts, and audit spreadsheets.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => setIsUploadModalOpen(true)}
          className="flex items-center gap-1.5"
        >
          <Upload size={14} /> Upload File
        </Button>
      </div>

      {downloadNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE4EE] bg-white px-4 py-3 text-[12.5px] text-[#0F172A] shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            <span className="truncate">{downloadNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setDownloadNotice(null)}
            className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          emphasis="slate"
          label="Total indexed files"
          value={`${files.length} Assets`}
          context="Shared across workspace departments"
          icon={<FileText size={16} />}
        />
        <KpiCard
          label="Storage footprint"
          value={`${(totalBytes / (1024 * 1024)).toFixed(2)} MB`}
          context="Local browser storage volume"
          icon={<HardDrive size={16} />}
        />
        <KpiCard
          label="eTIMS compliance binders"
          value={`${fiscalCount} Receipts`}
          context="Fiscal receipts tagged for review"
          icon={<ShieldCheck size={16} className="text-[#E03616]" />}
        />
      </div>

      <Surface className="p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            placeholder="Search by file name, author, or entity tag..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {(['ALL', 'DOCUMENT', 'SPREADSHEET', 'IMAGE', 'FISCAL_RECEIPT'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-[12px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#141D2E] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              {cat.replace('_', ' ')}
            </button>
          ))}
        </div>
      </Surface>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredFiles.map((file) => (
          <Surface
            key={file.id}
            padded
            className="flex flex-col justify-between gap-4 hover:border-[#C2D0DE] transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-[#F3F6FA] shrink-0">
                  {getCategoryIcon(file.category)}
                </div>
                <div className="min-w-0 flex-1">
                  <h4
                    className="font-semibold text-[13px] text-[#0F172A] truncate"
                    title={file.fileName}
                  >
                    {file.fileName}
                  </h4>
                  <span className="text-[11.5px] text-[#64748B] tabular-nums">
                    {(file.fileSize / 1024).toFixed(0)} KB · {file.category.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {file.relatedEntityTag && (
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#C42B0F] font-medium bg-[#E03616]/[0.06] px-2.5 py-1 rounded-md">
                  <Tag size={11} /> {file.relatedEntityTag}
                </div>
              )}

              <div className="text-[12px] text-[#64748B]">
                Uploaded by <span className="font-medium text-[#0F172A]">{file.uploadedBy}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EEF2F6] flex items-center justify-between text-[11.5px] text-[#64748B]">
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock size={11} /> {file.uploadedAt}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewFile(file)}
                  className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
                  title="Preview Asset"
                >
                  <Eye size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownloadNotice(file.fileName)}
                  className="p-1.5 text-[#64748B] hover:text-[#E03616] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
                  title="Download File"
                >
                  <Download size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFile(file.id)}
                  className="p-1.5 text-[#64748B] hover:text-[#C42B0F] hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  title="Delete File"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </Surface>
        ))}
      </div>

      <Modal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        title="Upload Asset to Workspace Vault"
        description="Index documents with bi-directional tagging to customers, invoices, or compliance receipts."
        maxWidth="md"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              File Name / Title <span className="text-[#E03616]">*</span>
            </label>
            <input
              required
              type="text"
              placeholder="e.g. KRA_Exemption_Certificate_Twiga_Foods.pdf"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Category
              </label>
              <select
                value={fileCategory}
                onChange={(e) => setFileCategory(e.target.value as WorkspaceFile['category'])}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
              >
                <option value="DOCUMENT">Document (PDF/DOCX)</option>
                <option value="SPREADSHEET">Spreadsheet (XLSX/CSV)</option>
                <option value="IMAGE">Image (PNG/JPG)</option>
                <option value="FISCAL_RECEIPT">Fiscal eTIMS Receipt</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Estimated Size (KB)
              </label>
              <input
                type="number"
                value={fileSizeKb}
                onChange={(e) => setFileSizeKb(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-mono focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              ERP / CRM Entity Tag
            </label>
            <input
              type="text"
              placeholder="e.g. Safaricom Enterprise, INV-2026-0189, or HQ Westlands"
              value={relatedTag}
              onChange={(e) => setRelatedTag(e.target.value)}
              className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#EEF2F6]">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsUploadModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Index &amp; Upload File
            </Button>
          </div>
        </form>
      </Modal>

      {previewFile && (
        <Modal
          isOpen={!!previewFile}
          onClose={() => setPreviewFile(null)}
          title={`Asset Preview: ${previewFile.fileName}`}
          description={`Indexed under ${previewFile.category} · ${(previewFile.fileSize / 1024).toFixed(0)} KB`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEF2F6] pb-3 text-[12.5px]">
              <span className="text-[#64748B]">Uploaded by</span>
              <span className="font-semibold text-[#0F172A]">{previewFile.uploadedBy}</span>
            </div>

            <div className="min-h-[160px] flex flex-col items-center justify-center p-6 bg-[#F8FAFC] rounded-xl border border-[#EEF2F6] text-center space-y-2.5">
              <div className="p-3 rounded-xl bg-white shadow-xs">
                {getCategoryIcon(previewFile.category)}
              </div>
              <div className="font-semibold text-[14px] text-[#0F172A]">{previewFile.fileName}</div>
              {previewFile.relatedEntityTag && (
                <Badge variant="bloodOrange">{previewFile.relatedEntityTag}</Badge>
              )}
              <p className="text-[12px] text-[#64748B] max-w-sm">
                Indexed metadata stored in the local browser workspace store for demonstration purposes.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setPreviewFile(null)}>
                Close Preview
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  triggerDownloadNotice(previewFile.fileName);
                  setPreviewFile(null);
                }}
                className="flex items-center gap-1.5"
              >
                <Download size={14} /> Download Document
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
