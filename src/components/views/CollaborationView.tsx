import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  BookOpen,
  FolderKanban,
  Video,
  Hash,
  Plus,
  Search,
  Pin,
  Lock,
  Users,
  CheckCircle2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { Surface } from '@/components/ui/Surface';
import {
  UserRole,
  ChannelRecord,
  MessageRecord,
  ThreadReplyRecord,
  WorkspaceFile,
  SharedNoteRecord,
} from '@/types';
import {
  loadCollaborationState,
  saveCollaborationState,
  CollaborationState,
} from '@/modules/collaboration/store';

import { MessageList } from '@/components/collaboration/MessageList';
import { MessageComposer } from '@/components/collaboration/MessageComposer';
import { ThreadDrawer } from '@/components/collaboration/ThreadDrawer';
import { CreateChannelModal } from '@/components/collaboration/CreateChannelModal';
import { WorkspaceFilesView } from '@/components/collaboration/WorkspaceFilesView';
import { SharedNotesView } from '@/components/collaboration/SharedNotesView';
import { HuddleModal } from '@/components/collaboration/HuddleModal';

interface CollaborationViewProps {
  userFullName: string;
  userRole: UserRole;
  userId?: string;
  currentPath?: string;
  onNavigate?: (path: string) => void;
}

type CollaborationTab = 'chat' | 'notes' | 'files';

export function CollaborationView({
  userFullName,
  userRole,
  userId = 'usr_super_admin',
  currentPath = '/collaboration',
  onNavigate,
}: CollaborationViewProps) {
  const [collabState, setCollabState] = useState<CollaborationState>(() =>
    loadCollaborationState()
  );

  const getTabFromPath = (path: string): CollaborationTab => {
    if (path.includes('/notes')) return 'notes';
    if (path.includes('/files')) return 'files';
    return 'chat';
  };

  const [activeTab, setActiveTab] = useState<CollaborationTab>(() =>
    getTabFromPath(currentPath)
  );

  useEffect(() => {
    setActiveTab(getTabFromPath(currentPath));
  }, [currentPath]);

  const handleTabChange = (tab: CollaborationTab) => {
    setActiveTab(tab);
    if (onNavigate) {
      if (tab === 'chat') onNavigate('/collaboration');
      if (tab === 'notes') onNavigate('/collaboration/notes');
      if (tab === 'files') onNavigate('/collaboration/files');
    }
  };

  const [activeChannelId, setActiveChannelId] = useState<string>(() => {
    return collabState.channels[0]?.id || 'ch_general';
  });
  const [channelSearch, setChannelSearch] = useState('');
  const [filterPinnedOnly, setFilterPinnedOnly] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [activeThreadMessage, setActiveThreadMessage] = useState<MessageRecord | null>(null);
  const [isHuddleOpen, setIsHuddleOpen] = useState(false);

  const updateStateAndPersist = (updater: (prev: CollaborationState) => CollaborationState) => {
    setCollabState((prev) => {
      const updated = updater(prev);
      saveCollaborationState(updated);
      return updated;
    });
  };

  const activeChannel =
    collabState.channels.find((c) => c.id === activeChannelId) ||
    collabState.channels[0];

  const handleCreateChannel = (newChannel: ChannelRecord) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      channels: [...prev.channels, newChannel],
    }));
    setActiveChannelId(newChannel.id);
  };

  const handleSendMessage = (content: string, attachments?: WorkspaceFile[]) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMsg: MessageRecord = {
      id: `msg_${Date.now()}`,
      channelId: activeChannelId,
      senderId: userId,
      senderName: userFullName,
      senderRole: userRole,
      senderAvatar: userFullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      content,
      timestamp,
      reactions: [],
      attachments: attachments && attachments.length > 0 ? attachments : undefined,
      replyCount: 0,
      isPinned: false,
    };

    updateStateAndPersist((prev) => ({
      ...prev,
      messages: [...prev.messages, newMsg],
    }));
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    updateStateAndPersist((prev) => {
      const updatedMessages = prev.messages.map((msg) => {
        if (msg.id !== messageId) return msg;

        const existingReaction = msg.reactions.find((r) => r.emoji === emoji);
        let newReactions = [...msg.reactions];

        if (existingReaction) {
          if (existingReaction.users.includes(userFullName)) {
            const newUsers = existingReaction.users.filter((u) => u !== userFullName);
            if (newUsers.length === 0) {
              newReactions = newReactions.filter((r) => r.emoji !== emoji);
            } else {
              newReactions = newReactions.map((r) =>
                r.emoji === emoji ? { ...r, count: newUsers.length, users: newUsers } : r
              );
            }
          } else {
            newReactions = newReactions.map((r) =>
              r.emoji === emoji
                ? { ...r, count: r.count + 1, users: [...r.users, userFullName] }
                : r
            );
          }
        } else {
          newReactions.push({
            emoji,
            count: 1,
            users: [userFullName],
          });
        }

        return { ...msg, reactions: newReactions };
      });

      return { ...prev, messages: updatedMessages };
    });
  };

  const handleTogglePin = (messageId: string) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === messageId ? { ...m, isPinned: !m.isPinned } : m
      ),
    }));
  };

  const handleOpenThread = (message: MessageRecord) => {
    setActiveThreadMessage(message);
  };

  const handleSendThreadReply = (content: string) => {
    if (!activeThreadMessage) return;

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const reply: ThreadReplyRecord = {
      id: `reply_${Date.now()}`,
      messageId: activeThreadMessage.id,
      senderId: userId,
      senderName: userFullName,
      senderRole: userRole,
      senderAvatar: userFullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      content,
      timestamp,
    };

    updateStateAndPersist((prev) => {
      const existingReplies = prev.threadReplies[activeThreadMessage.id] || [];
      const updatedReplies = {
        ...prev.threadReplies,
        [activeThreadMessage.id]: [...existingReplies, reply],
      };

      const updatedMessages = prev.messages.map((m) =>
        m.id === activeThreadMessage.id
          ? {
              ...m,
              replyCount: (m.replyCount || 0) + 1,
              lastReplyAt: timestamp,
            }
          : m
      );

      return {
        ...prev,
        threadReplies: updatedReplies,
        messages: updatedMessages,
      };
    });

    setActiveThreadMessage((prev) =>
      prev
        ? {
            ...prev,
            replyCount: (prev.replyCount || 0) + 1,
            lastReplyAt: timestamp,
          }
        : null
    );
  };

  const handleUploadFile = (newFile: WorkspaceFile) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      files: [newFile, ...prev.files],
    }));
  };

  const handleDeleteFile = (fileId: string) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      files: prev.files.filter((f) => f.id !== fileId),
    }));
  };

  const handleCreateNote = (newNote: SharedNoteRecord) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      notes: [newNote, ...prev.notes],
    }));
  };

  const handleUpdateNote = (noteId: string, updates: Partial<SharedNoteRecord>) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === noteId ? { ...n, ...updates } : n)),
    }));
  };

  const handleDeleteNote = (noteId: string) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
    }));
  };

  const handleUpdateHuddleNotes = (notesText: string) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      huddle: {
        ...prev.huddle,
        meetingNotes: notesText,
      },
    }));
  };

  const handleFileDownloadNotice = (file: WorkspaceFile) => {
    setDownloadNotice(`Prepared "${file.fileName}" (${(file.fileSize / 1024).toFixed(0)} KB) — local preview mode.`);
    setTimeout(() => setDownloadNotice(null), 4000);
  };

  const currentChannelMessages = collabState.messages.filter((m) => {
    const isChannel = m.channelId === activeChannelId;
    if (filterPinnedOnly) return isChannel && m.isPinned;
    return isChannel;
  });

  const activeThreadReplies = activeThreadMessage
    ? collabState.threadReplies[activeThreadMessage.id] || []
    : [];

  const filteredChannels = collabState.channels.filter((c) =>
    c.name.toLowerCase().includes(channelSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Collaboration"
        meta={`${collabState.channels.length} channels · ${collabState.notes.length} notes · ${collabState.files.length} files`}
        title="Team Collaboration Hub"
        description="Channel messaging, threaded discussions, living operational notes with CRM/ERP lineage, encrypted workspace files, and interactive huddle demo."
        actions={
          <button
            type="button"
            onClick={() => setIsHuddleOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#E03616] text-white hover:bg-[#C42B0F] text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(224,54,22,0.28)] cursor-pointer"
          >
            <Video size={15} />
            <span>Demo Huddle (#{activeChannel?.name || 'general'})</span>
          </button>
        }
      />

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
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <SectionTabs<CollaborationTab>
        variant="underline"
        activeId={activeTab}
        onChange={handleTabChange}
        items={[
          { id: 'chat', label: 'Channels & Messages', count: collabState.channels.length, icon: <MessageSquare size={15} /> },
          { id: 'notes', label: 'Living Notes', count: collabState.notes.length, icon: <BookOpen size={15} /> },
          { id: 'files', label: 'Workspace Files', count: collabState.files.length, icon: <FolderKanban size={15} /> },
        ]}
      />

      {/* Tab 1: Channels & Messages Core */}
      {activeTab === 'chat' && (
        <Surface className="grid grid-cols-1 md:grid-cols-12 min-h-[600px]">
          {/* Left Rail: Slate Blue Channel Directory */}
          <div className="md:col-span-4 lg:col-span-3 bg-[#111827] text-slate-200 p-3.5 flex flex-col justify-between border-b md:border-b-0 md:border-r border-[#1F2937]">
            <div className="space-y-3">
              <div className="flex items-center justify-between px-2 pt-1">
                <span className="text-[11px] font-semibold tracking-wide text-slate-400">
                  Channels
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreateChannelOpen(true)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                  title="Create Channel"
                >
                  <Plus size={15} />
                </button>
              </div>

              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter channels..."
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.08] bg-white/[0.05] pl-8 pr-2.5 py-1.5 text-[12px] text-white placeholder-slate-400 focus:border-[#E03616] focus:outline-none"
                />
              </div>

              <div className="space-y-0.5 max-h-[200px] md:max-h-[430px] overflow-y-auto">
                {filteredChannels.map((ch) => {
                  const isActive = activeChannelId === ch.id;
                  const channelMsgCount = collabState.messages.filter(
                    (m) => m.channelId === ch.id
                  ).length;

                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setActiveChannelId(ch.id);
                        setFilterPinnedOnly(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-[13px] transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white/[0.11] text-white font-semibold'
                          : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate min-w-0">
                        {ch.isPrivate ? (
                          <Lock size={13} className={isActive ? 'text-[#F15A3B] shrink-0' : 'text-slate-400 shrink-0'} />
                        ) : (
                          <Hash size={13} className={isActive ? 'text-[#F15A3B] shrink-0' : 'text-slate-400 shrink-0'} />
                        )}
                        <span className="truncate">{ch.name}</span>
                      </div>

                      <div className="shrink-0 ml-2">
                        {ch.unreadCount && ch.unreadCount > 0 ? (
                          <span className="bg-[#E03616] text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums">
                            {ch.unreadCount}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {channelMsgCount}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 pt-3.5 border-t border-white/[0.08] px-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-white">Audio Huddle (Demo)</span>
                <button
                  type="button"
                  onClick={() => setIsHuddleOpen(true)}
                  className="text-[11.5px] text-[#F15A3B] hover:text-white font-semibold transition-colors cursor-pointer"
                >
                  Open
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Simulated in-browser signaling preview. No live WebRTC call server.
              </p>
            </div>
          </div>

          {/* Right Column: Main Message Stream */}
          <div className="md:col-span-8 lg:col-span-9 flex flex-col justify-between p-4 sm:p-5 bg-white min-w-0">
            <div className="border-b border-[#EEF2F6] pb-3.5 mb-3 flex flex-wrap items-start sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[16px] font-semibold text-[#0F172A] flex items-center gap-1.5">
                    {activeChannel.isPrivate ? (
                      <Lock size={15} className="text-[#E03616] shrink-0" />
                    ) : (
                      <Hash size={15} className="text-[#E03616] shrink-0" />
                    )}
                    {activeChannel.name}
                  </span>
                  <Badge variant="frost" className="tabular-nums">
                    <Users size={11} className="mr-1 inline" />
                    {activeChannel.memberCount} members
                  </Badge>
                </div>
                <p className="mt-1 text-[12.5px] text-[#64748B] truncate">
                  {activeChannel.description}
                  {activeChannel.topic ? ` · Topic: ${activeChannel.topic}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFilterPinnedOnly(!filterPinnedOnly)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer ${
                    filterPinnedOnly
                      ? 'bg-[#E03616]/[0.08] text-[#C42B0F] border-[#E03616]/30 font-semibold'
                      : 'border-[#DCE4EE] text-[#475569] hover:bg-[#F5F8FC]'
                  }`}
                  title="Filter Pinned Messages"
                >
                  <Pin size={13} className={filterPinnedOnly ? 'rotate-45' : ''} />
                  <span>Pinned</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsHuddleOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141D2E] text-white hover:bg-[#1E2B44] text-[12px] font-semibold transition-colors cursor-pointer"
                >
                  <Video size={13} className="text-[#F15A3B]" />
                  <span>Huddle</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[420px] pr-1 space-y-2">
              {currentChannelMessages.length === 0 ? (
                <div className="py-20 text-center space-y-2">
                  <div className="h-11 w-11 mx-auto rounded-xl bg-[#F1F5F9] flex items-center justify-center text-[#64748B]">
                    <MessageSquare size={18} />
                  </div>
                  <h4 className="text-[14px] font-semibold text-[#0F172A]">
                    {filterPinnedOnly
                      ? 'No pinned messages in this channel'
                      : `Welcome to #${activeChannel.name}`}
                  </h4>
                  <p className="text-[12.5px] text-[#64748B] max-w-sm mx-auto">
                    {filterPinnedOnly
                      ? 'Hover over any message and select Pin to keep key operational decisions easy to find.'
                      : 'Start the conversation below or attach documents from the workspace files vault.'}
                  </p>
                </div>
              ) : (
                <MessageList
                  messages={currentChannelMessages}
                  currentUserName={userFullName}
                  onOpenThread={handleOpenThread}
                  onToggleReaction={handleToggleReaction}
                  onTogglePin={handleTogglePin}
                  onDownloadFile={handleFileDownloadNotice}
                />
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-[#EEF2F6]">
              <MessageComposer
                onSendMessage={handleSendMessage}
                placeholder={`Message #${activeChannel.name}...`}
                availableFiles={collabState.files}
              />
            </div>
          </div>
        </Surface>
      )}

      {activeTab === 'notes' && (
        <SharedNotesView
          notes={collabState.notes}
          onCreateNote={handleCreateNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          currentUserName={userFullName}
          currentUserRole={userRole}
        />
      )}

      {activeTab === 'files' && (
        <WorkspaceFilesView
          files={collabState.files}
          onUploadFile={handleUploadFile}
          onDeleteFile={handleDeleteFile}
          currentUserName={userFullName}
        />
      )}

      <ThreadDrawer
        isOpen={!!activeThreadMessage}
        onClose={() => setActiveThreadMessage(null)}
        parentMessage={activeThreadMessage}
        replies={activeThreadReplies}
        onSendReply={handleSendThreadReply}
      />

      <CreateChannelModal
        isOpen={isCreateChannelOpen}
        onClose={() => setIsCreateChannelOpen(false)}
        onCreateChannel={handleCreateChannel}
        currentUserId={userId}
      />

      <HuddleModal
        isOpen={isHuddleOpen}
        onClose={() => setIsHuddleOpen(false)}
        huddle={collabState.huddle}
        onUpdateNotes={handleUpdateHuddleNotes}
        currentUserId={userId}
      />
    </div>
  );
}
