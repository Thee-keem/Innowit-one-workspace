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
  Globe,
  Users,
  Radio,
  Download,
  Tag,
  Paperclip,
  Share2,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import {
  UserRole,
  ChannelRecord,
  MessageRecord,
  ThreadReplyRecord,
  WorkspaceFile,
  SharedNoteRecord,
  HuddleSessionRecord,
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

const tabConfig: { id: CollaborationTab; label: string; icon: React.ElementType }[] = [
  { id: 'chat', label: 'Channels & Messages', icon: MessageSquare },
  { id: 'notes', label: 'Living Notes & Docs', icon: BookOpen },
  { id: 'files', label: 'Workspace Files & Vault', icon: FolderKanban },
];

export function CollaborationView({
  userFullName,
  userRole,
  userId = 'usr_super_admin',
  currentPath = '/collaboration',
  onNavigate,
}: CollaborationViewProps) {
  // Global hydrated collaboration state from LocalStorage
  const [collabState, setCollabState] = useState<CollaborationState>(() =>
    loadCollaborationState()
  );

  // Active sub-tab derived from URL or state
  const getTabFromPath = (path: string): CollaborationTab => {
    if (path.includes('/notes')) return 'notes';
    if (path.includes('/files')) return 'files';
    return 'chat';
  };

  const [activeTab, setActiveTab] = useState<CollaborationTab>(() =>
    getTabFromPath(currentPath)
  );

  // Sync tab with external currentPath changes
  useEffect(() => {
    setActiveTab(getTabFromPath(currentPath));
  }, [currentPath]);

  // Handle Tab Switch
  const handleTabChange = (tab: CollaborationTab) => {
    setActiveTab(tab);
    if (onNavigate) {
      if (tab === 'chat') onNavigate('/collaboration');
      if (tab === 'notes') onNavigate('/collaboration/notes');
      if (tab === 'files') onNavigate('/collaboration/files');
    }
  };

  // Channels & Messages State
  const [activeChannelId, setActiveChannelId] = useState<string>(() => {
    return collabState.channels[0]?.id || 'ch_general';
  });
  const [channelSearch, setChannelSearch] = useState('');
  const [filterPinnedOnly, setFilterPinnedOnly] = useState(false);

  // Modals & Drawers
  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [activeThreadMessage, setActiveThreadMessage] = useState<MessageRecord | null>(null);
  const [isHuddleOpen, setIsHuddleOpen] = useState(false);

  // Save to localStorage whenever collabState changes
  const updateStateAndPersist = (updater: (prev: CollaborationState) => CollaborationState) => {
    setCollabState((prev) => {
      const updated = updater(prev);
      saveCollaborationState(updated);
      return updated;
    });
  };

  // Channel Operations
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

  // Message Operations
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

  // Emoji Reactions Toggle
  const handleToggleReaction = (messageId: string, emoji: string) => {
    updateStateAndPersist((prev) => {
      const updatedMessages = prev.messages.map((msg) => {
        if (msg.id !== messageId) return msg;

        const existingReaction = msg.reactions.find((r) => r.emoji === emoji);
        let newReactions = [...msg.reactions];

        if (existingReaction) {
          if (existingReaction.users.includes(userFullName)) {
            // Remove user reaction
            const newUsers = existingReaction.users.filter((u) => u !== userFullName);
            if (newUsers.length === 0) {
              newReactions = newReactions.filter((r) => r.emoji !== emoji);
            } else {
              newReactions = newReactions.map((r) =>
                r.emoji === emoji ? { ...r, count: newUsers.length, users: newUsers } : r
              );
            }
          } else {
            // Add user reaction
            newReactions = newReactions.map((r) =>
              r.emoji === emoji
                ? { ...r, count: r.count + 1, users: [...r.users, userFullName] }
                : r
            );
          }
        } else {
          // New reaction emoji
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

  // Message Pin Toggle
  const handleTogglePin = (messageId: string) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === messageId ? { ...m, isPinned: !m.isPinned } : m
      ),
    }));
  };

  // Thread Replies Operations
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

      // Also increment parent message replyCount and lastReplyAt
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

    // Update active thread message instance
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

  // Workspace Files Operations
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

  // Shared Notes Operations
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

  // Huddle Notes Sync
  const handleUpdateHuddleNotes = (notesText: string) => {
    updateStateAndPersist((prev) => ({
      ...prev,
      huddle: {
        ...prev.huddle,
        meetingNotes: notesText,
      },
    }));
  };

  // Filter messages for current channel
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
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2">
              <MessageSquare className="text-[#E03616]" size={22} />
              Team Collaboration Engine
            </h1>
            <Badge variant="secondary">Phase 2 Core</Badge>
          </div>
          <p className="mt-0.5 text-xs text-[#54657E]">
            Channels, real-time message threads, Living Notes with CRM/ERP lineage, encrypted files vault, and offline huddle notes (media unavailable).
          </p>
        </div>

        {/* Global Action: Huddle launcher (media unavailable) */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsHuddleOpen(true)}
            className="flex items-center gap-2 text-xs"
            title="Huddles are unavailable in this build: no real-time media service is provisioned"
            disabled
          >
            <Video size={14} className="text-slate-400" />
            <span className="text-slate-400">Huddle (unavailable)</span>
          </Button>
        </div>
      </div>

      {/* Primary Sub-Tabs Navigation */}
      <Tabs
        tabs={tabConfig.map((tab, index) => ({
          id: tab.id,
          label: tab.label,
          icon: <tab.icon size={14} />,
          badge: tab.id === 'chat' ? collabState.channels.length :
                 tab.id === 'notes' ? collabState.notes.length :
                 collabState.files.length,
        }))}
        activeTab={activeTab}
        onChange={(tabId: string) => handleTabChange(tabId as CollaborationTab)}
        variant="pills"
        fullWidth
      />

      {/* Tab Panels */}
      <TabPanel id="chat" activeTab={activeTab}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-0 rounded-2xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs min-h-[480px] md:min-h-[620px]">
          {/* Left Column - Channel Sidebar */}
          <div className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-[#243048] bg-[#1B2436] p-3 flex flex-col justify-between text-slate-200 max-h-[280px] md:max-h-none md:min-h-[620px]">
            <div className="space-y-3">
              {/* Channel Header + Create Button */}
              <div className="flex items-center justify-between px-2 pt-1">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Workspace Channels
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsCreateChannelOpen(true)}
                  title="Create Channel"
                  aria-label="Create Channel"
                >
                  <Plus size={15} />
                </Button>
              </div>

              {/* Quick Channel Search */}
              <div className="relative px-1">
                <Search size={12} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Jump to channel..."
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  className="rounded-lg border border-[#2D3A52] bg-[#141B29] pl-7 pr-2.5 py-1 text-[11px] text-white placeholder-slate-400 focus:border-[#E03616] focus:outline-none"
                />
              </div>

              {/* Channel List */}
              <div className="space-y-1 max-h-[420px] overflow-y-auto px-1">
                {filteredChannels.map((ch) => {
                  const isActive = activeChannelId === ch.id;
                  const channelMsgCount = collabState.messages.filter(
                    (m) => m.channelId === ch.id
                  ).length;

                  return (
                    <button
                      key={ch.id}
                      onClick={() => {
                        setActiveChannelId(ch.id);
                        setFilterPinnedOnly(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition-all cursor-pointer group ${
                        isActive
                          ? 'bg-[#27334D] text-white font-bold border-l-2 border-[#E03616]'
                          : 'text-slate-300 hover:bg-[#243048] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {ch.isPrivate ? (
                          <Lock size={13} className={isActive ? 'text-[#E03616]' : 'text-slate-400'} />
                        ) : (
                          <Hash size={13} className={isActive ? 'text-[#E03616]' : 'text-slate-400'} />
                        )}
                        <span className="truncate">{ch.name}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {ch.unreadCount && ch.unreadCount > 0 ? (
                          <span className="bg-[#E03616] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full font-mono">
                            {ch.unreadCount}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-mono group-hover:text-slate-200">
                            {channelMsgCount}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Channel Status / Huddle Info */}
            <div className="pt-3 border-t border-[#2D3A52] text-[11px] text-slate-300 px-2 space-y-2 bg-[#161E2E] -mx-3 -mb-3 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-slate-500" />
                  <span className="text-white font-semibold text-xs">Huddle (unavailable)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsHuddleOpen(true)}
                  className="text-[10px] text-[#E03616] hover:underline font-bold cursor-pointer"
                  title="Huddles are unavailable: no real-time media service is provisioned"
                >
                  Details
                </button>
              </div>
              <div className="text-[10px] text-slate-400">
                No real-time media service is provisioned in this build.
              </div>
            </div>
          </div>

          {/* Right Column - Main Chat Room */}
          <div className="md:col-span-8 lg:col-span-9 flex flex-col justify-between p-3 sm:p-4 bg-white relative min-h-[420px] md:min-h-[620px]">
            {/* Channel Header Bar */}
            <div className="border-b border-[#D8E2EC] pb-3 mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-[#0F172A] flex items-center gap-1 font-mono">
                    {activeChannel.isPrivate ? (
                      <Lock size={16} className="text-[#E03616]" />
                    ) : (
                      <Hash size={16} className="text-[#E03616]" />
                    )}
                    {activeChannel.name}
                  </span>
                  <Badge variant="default" className="text-[10px] text-[#1B2436] font-mono">
                    <Users size={11} className="mr-1 inline text-[#54657E]" />
                    {activeChannel.memberCount} members
                  </Badge>
                </div>
                <div className="mt-0.5 text-xs text-[#54657E] max-w-xl truncate">
                  {activeChannel.description}
                  {activeChannel.topic && (
                    <span className="ml-2 font-mono text-[11px] text-[#1B2436] font-medium border-l border-[#D8E2EC] pl-2">
                      Topic: {activeChannel.topic}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex items-center gap-2">
                <Button
                  variant={filterPinnedOnly ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setFilterPinnedOnly(!filterPinnedOnly)}
                  title="Filter Pinned Messages"
                  className="flex items-center gap-1"
                >
                  <Pin size={12} className={filterPinnedOnly ? 'rotate-45' : ''} />
                  <span>Pinned</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsHuddleOpen(true)}
                  title="Huddles unavailable: no real-time media service provisioned"
                  disabled
                  className="flex items-center gap-1.5"
                >
                  <Video size={13} className="text-[#E03616]" />
                  <span className="text-slate-400">Huddle (off)</span>
                </Button>
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto max-h-[420px] pr-2 space-y-2">
              {currentChannelMessages.length === 0 ? (
                <div className="py-20 text-center space-y-2">
                  <div className="h-10 w-10 mx-auto rounded-full bg-[#F0F4F8] flex items-center justify-center text-[#54657E]">
                    <MessageSquare size={18} />
                  </div>
                  <h4 className="text-sm font-bold text-[#0F172A]">
                    {filterPinnedOnly
                      ? 'No pinned messages in this channel'
                      : `Welcome to #${activeChannel.name}`}
                  </h4>
                  <p className="text-xs text-[#64748B] max-w-sm mx-auto">
                    {filterPinnedOnly
                      ? 'Hover over any message and click the pin icon to pin important operational guidelines.'
                      : 'This is the start of this channel. Send the first message or attach workspace documents.'}
                  </p>
                </div>
              ) : (
                <MessageList
                  messages={currentChannelMessages}
                  currentUserName={userFullName}
                  onOpenThread={handleOpenThread}
                  onToggleReaction={handleToggleReaction}
                  onTogglePin={handleTogglePin}
                  onDownloadFile={(f) => {
                    alert(`Downloading "${f.fileName}"...`);
                  }}
                />
              )}
            </div>

            {/* Rich Message Composer */}
            <div className="mt-3">
              <MessageComposer
                onSendMessage={handleSendMessage}
                placeholder={`Message #${activeChannel.name}...`}
                availableFiles={collabState.files}
              />
            </div>
          </div>
        </div>
      </TabPanel>

      <TabPanel id="notes" activeTab={activeTab}>
        <SharedNotesView
          notes={collabState.notes}
          onCreateNote={handleCreateNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          currentUserName={userFullName}
          currentUserRole={userRole}
        />
      </TabPanel>

      <TabPanel id="files" activeTab={activeTab}>
        <WorkspaceFilesView
          files={collabState.files}
          onUploadFile={handleUploadFile}
          onDeleteFile={handleDeleteFile}
          currentUserName={userFullName}
        />
      </TabPanel>

      {/* Slide-Out Thread Drawer */}
      <ThreadDrawer
        isOpen={!!activeThreadMessage}
        onClose={() => setActiveThreadMessage(null)}
        parentMessage={activeThreadMessage}
        replies={activeThreadReplies}
        onSendReply={handleSendThreadReply}
      />

      {/* Create Channel Modal */}
      <CreateChannelModal
        isOpen={isCreateChannelOpen}
        onClose={() => setIsCreateChannelOpen(false)}
        onCreateChannel={handleCreateChannel}
        currentUserId={userId}
      />

      {/* Huddle notes panel (media unavailable) */}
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