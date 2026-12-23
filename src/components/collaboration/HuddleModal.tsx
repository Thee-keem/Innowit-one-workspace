import React, { useState } from 'react';
import { AlertTriangle, Mic, Video, Monitor, X, Users, FileText } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { HuddleSessionRecord } from '@/types';

interface HuddleModalProps {
  isOpen: boolean;
  onClose: () => void;
  huddle: HuddleSessionRecord;
  onUpdateNotes: (notes: string) => void;
  currentUserId: string;
}

const UNAVAILABLE_REASON =
  'No real-time media service (SFU/TURN + signaling) is provisioned in this build.';

/**
 * Huddle panel — honestly scoped for IOU-STARTUP-002 DEF-011.
 *
 * Innowit One does not ship an SFU, TURN relay or signaling service, so this
 * panel cannot carry audio, video or screen share. It is intentionally a local
 * notes scratchpad: the media controls are visible but disabled so the missing
 * capability is explicit rather than simulated. See the DEF-011 backlog item.
 */
export function HuddleModal({
  isOpen,
  onClose,
  huddle,
  onUpdateNotes,
}: HuddleModalProps) {
  const [meetingNotes, setMeetingNotes] = useState(huddle.meetingNotes);

  if (!isOpen) return null;

  const handleNotesChange = (val: string) => {
    setMeetingNotes(val);
    onUpdateNotes(val);
  };

  const disabledControlClass =
    'p-2.5 rounded-full bg-[#27334D] text-slate-500 opacity-50 cursor-not-allowed';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/75 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-4xl rounded-2xl border border-[#2D3A52] bg-[#141B29] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#243048] px-6 py-3.5 bg-[#1B2436]">
          <div className="flex items-center gap-2.5">
            <h3 className="font-bold text-sm text-white">Huddle Notes — #{huddle.channelName}</h3>
            <Badge variant="neutral" className="text-[10px] font-bold font-mono">
              OFFLINE
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-[#D8E2EC] bg-[#141B29] px-2.5 py-1 rounded border border-[#2D3A52] flex items-center gap-1.5">
              <Users size={12} className="text-slate-400" /> {huddle.participants.length} listed
            </span>
            <button
              onClick={onClose}
              className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-[#243048] cursor-pointer"
              aria-label="Close huddle notes"
            >
              Close
            </button>
          </div>
        </div>

        {/* Honest unavailability notice */}
        <div
          role="status"
          className="bg-amber-500/10 px-6 py-3 border-b border-amber-500/30 flex items-start gap-2.5 text-[11px] leading-relaxed text-amber-200"
        >
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
          <span>
            <strong className="font-semibold">Huddles are unavailable in this build.</strong>{' '}
            {UNAVAILABLE_REASON} This panel is a local notes scratchpad only; no call is joined
            and no media is transmitted.
          </span>
        </div>

        {/* Participants (information only) */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#0F172A]">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Participants (not connected)
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {huddle.participants.map((p) => (
              <div
                key={p.userId}
                className="rounded-xl border border-[#243048] bg-[#161D2C] p-4 flex flex-col items-center justify-between min-h-[140px]"
              >
                <div className="my-auto h-14 w-14 rounded-full bg-[#27334D] border border-[#2D3A52] flex items-center justify-center text-base font-bold text-white">
                  {p.avatar}
                </div>
                <div className="w-full text-center mt-2">
                  <div className="text-xs font-bold text-white truncate">{p.fullName}</div>
                  <div className="text-[10px] text-[#D8E2EC] font-mono uppercase">{p.role}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Working local notes */}
          <div className="mt-6 rounded-xl border border-[#243048] bg-[#161D2C] p-4">
            <div className="flex items-center gap-2 mb-2 text-xs font-bold text-white">
              <FileText size={14} className="text-[#E03616]" />
              <span>Huddle Notes (offline)</span>
            </div>
            <textarea
              rows={4}
              placeholder="Record decisions, task assignments, or follow-up items..."
              value={meetingNotes}
              onChange={(e) => handleNotesChange(e.target.value)}
              className="w-full rounded-lg border border-[#243048] bg-[#0F172A] p-2.5 text-xs text-slate-200 placeholder-slate-500 focus:border-[#E03616] focus:outline-none"
            />
            <p className="mt-1.5 text-[10px] text-slate-500">
              Notes are stored in this workspace only. They are not shared with other users.
            </p>
          </div>
        </div>

        {/* Bottom control bar — media controls disabled, not simulated */}
        <div className="flex items-center justify-between border-t border-[#243048] px-6 py-3.5 bg-[#1B2436]">
          <div className="text-xs text-slate-400 font-mono">
            Started: {huddle.startedAt}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className={disabledControlClass}
              title="Unavailable: no real-time media service provisioned"
            >
              <Mic size={16} />
            </button>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className={disabledControlClass}
              title="Unavailable: no real-time media service provisioned"
            >
              <Video size={16} />
            </button>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className={disabledControlClass}
              title="Unavailable: no real-time media service provisioned"
            >
              <Monitor size={16} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="ml-3 px-4 py-2 rounded-full bg-[#27334D] hover:bg-[#334261] text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
              title="Close huddle notes"
            >
              <X size={14} /> Close
            </button>
          </div>

          <div className="text-[10px] text-slate-500 font-mono">media disabled</div>
        </div>
      </div>
    </div>
  );
}
