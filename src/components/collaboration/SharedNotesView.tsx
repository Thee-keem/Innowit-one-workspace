import React, { useState } from 'react';
import { Plus, Search, Pin, Tag, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Surface } from '@/components/ui/Surface';
import { SharedNoteRecord } from '@/types';

interface SharedNotesViewProps {
  notes: SharedNoteRecord[];
  onCreateNote: (note: SharedNoteRecord) => void;
  onUpdateNote: (noteId: string, updates: Partial<SharedNoteRecord>) => void;
  onDeleteNote: (noteId: string) => void;
  currentUserName: string;
  currentUserRole: string;
}

export function SharedNotesView({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  currentUserName,
  currentUserRole,
}: SharedNotesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [activeNote, setActiveNote] = useState<SharedNoteRecord | null>(notes[0] || null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<SharedNoteRecord['category']>('SALES');
  const [linkedEntityType, setLinkedEntityType] = useState<SharedNoteRecord['linkedEntityType']>('CUSTOMER');
  const [linkedEntityName, setLinkedEntityName] = useState('');

  const filteredNotes = notes.filter((n) => {
    const matchesSearch =
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (n.linkedEntityName && n.linkedEntityName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = selectedCategory === 'ALL' || n.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newNote: SharedNoteRecord = {
      id: `note_${Date.now()}`,
      title: title.trim(),
      content: content.trim() || 'No content drafted.',
      category,
      authorName: currentUserName,
      authorRole: currentUserRole,
      updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      linkedEntityType,
      linkedEntityName: linkedEntityName.trim() || undefined,
      isPinned: false,
    };

    onCreateNote(newNote);
    setActiveNote(newNote);
    setIsCreateModalOpen(false);
    setTitle('');
    setContent('');
    setLinkedEntityName('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#0F172A]">Shared Operational Notes</h2>
          <p className="mt-0.5 text-[12.5px] text-[#64748B]">
            Living knowledge documents linked directly to CRM accounts, deals, and ERP invoices.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => setIsCreateModalOpen(true)}
          className="flex items-center gap-1.5"
        >
          <Plus size={14} /> New Shared Note
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <Surface className="lg:col-span-4">
          <div className="p-3.5 border-b border-[#EEF2F6] space-y-2.5">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                placeholder="Search notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-8 pr-2.5 py-1.5 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['ALL', 'SALES', 'FINANCE', 'COMPLIANCE', 'ENGINEERING'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[#141D2E] text-white'
                      : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  {cat.charAt(0) + cat.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#EEF2F6] max-h-[560px] overflow-y-auto">
            {filteredNotes.map((note) => {
              const isSelected = activeNote?.id === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setActiveNote(note)}
                  className={`w-full p-4 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#F3F6FA]' : 'hover:bg-[#FAFBFD]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[13px] truncate ${
                        isSelected ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#1E293B]'
                      }`}
                    >
                      {note.title}
                    </span>
                    {note.isPinned && (
                      <Pin size={12} className="text-[#E03616] rotate-45 shrink-0" />
                    )}
                  </div>

                  <p className="mt-1 text-[12px] text-[#64748B] line-clamp-2 leading-relaxed">
                    {note.content.replace(/[#*`-]/g, '')}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#64748B] font-medium">
                      {note.category.charAt(0) + note.category.slice(1).toLowerCase()}
                    </span>
                    {note.linkedEntityName && (
                      <span className="text-[#C42B0F] font-medium truncate max-w-[150px]">
                        {note.linkedEntityName}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Surface>

        {/* Right Detail Viewer */}
        <Surface padded className="lg:col-span-8 min-h-[540px] flex flex-col justify-between gap-6">
          {activeNote ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-[#EEF2F6] pb-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#0F172A]">
                      {activeNote.title}
                    </h3>
                    <Badge variant="frost">{activeNote.category}</Badge>
                  </div>
                  <div className="mt-1 text-[12.5px] text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      Authored by <strong className="text-[#0F172A] font-medium">{activeNote.authorName}</strong> ({activeNote.authorRole})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[12px]">{activeNote.updatedAt}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateNote(activeNote.id, { isPinned: !activeNote.isPinned })}
                    className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                      activeNote.isPinned
                        ? 'border-[#E03616]/30 text-[#E03616] bg-[#E03616]/[0.06]'
                        : 'border-[#DCE4EE] text-[#64748B] hover:bg-[#F1F5F9]'
                    }`}
                    title={activeNote.isPinned ? 'Unpin note' : 'Pin note'}
                  >
                    <Pin size={14} className={activeNote.isPinned ? 'rotate-45' : ''} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(activeNote.id)}
                    className="p-2 rounded-lg border border-[#DCE4EE] text-[#64748B] hover:text-[#C42B0F] hover:bg-rose-50 transition-colors cursor-pointer"
                    title="Delete note"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {activeNote.linkedEntityName && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#EEF2F6] text-[12.5px]">
                  <div className="flex items-center gap-2">
                    <Tag size={13} className="text-[#E03616]" />
                    <span className="text-[#64748B]">Linked {activeNote.linkedEntityType}:</span>
                    <span className="font-semibold text-[#0F172A]">{activeNote.linkedEntityName}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#64748B]">Audit lineage active</span>
                </div>
              )}

              <div className="text-[13.5px] text-[#1E293B] leading-relaxed whitespace-pre-wrap">
                {activeNote.content}
              </div>
            </div>
          ) : (
            <div className="py-24 text-center text-[13px] text-[#64748B]">
              Select a note on the left or create a new one to begin reviewing.
            </div>
          )}

          {activeNote && (
            <div className="border-t border-[#EEF2F6] pt-3.5 text-[11.5px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
              <span>Innowit One Shared Notes</span>
              <span>Saved automatically in local browser store</span>
            </div>
          )}
        </Surface>
      </div>

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Shared Note"
        description="Draft operational knowledge and link it to CRM clients, deals, or tax invoices."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Note Title <span className="text-[#E03616]">*</span>
            </label>
            <input
              required
              type="text"
              placeholder="e.g. NCBA Corporate Treasury Transfer Checklist"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SharedNoteRecord['category'])}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
              >
                <option value="SALES">Commercial / Sales</option>
                <option value="FINANCE">Finance &amp; Accounting</option>
                <option value="COMPLIANCE">eTIMS &amp; Tax Compliance</option>
                <option value="ENGINEERING">Operations &amp; Warehousing</option>
                <option value="GENERAL">General Operational</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Link to Entity Type
              </label>
              <select
                value={linkedEntityType}
                onChange={(e) => setLinkedEntityType(e.target.value as SharedNoteRecord['linkedEntityType'])}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
              >
                <option value="CUSTOMER">Customer Account</option>
                <option value="DEAL">Deals Pipeline</option>
                <option value="INVOICE">Sales Invoice</option>
                <option value="PROJECT">Operational Project</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Linked Entity Name / Identifier
            </label>
            <input
              type="text"
              placeholder="e.g. Safaricom Enterprise PLC or INV-2026-0189"
              value={linkedEntityName}
              onChange={(e) => setLinkedEntityName(e.target.value)}
              className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Note Content
            </label>
            <textarea
              rows={6}
              placeholder="Document executive decisions, meeting minutes, SLA guidelines..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#EEF2F6]">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Shared Note
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
