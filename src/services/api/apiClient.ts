import { getAccessToken } from '../../utils/auth';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

let dynamicApiBase: string | null = null;

/**
 * Set the API base URL dynamically (called from Tauri backend-ready event)
 */
export function setApiBaseUrl(url: string) {
  dynamicApiBase = url.replace(/\/$/, '') + '/api';
  console.log('[ApiClient] API base URL set to:', dynamicApiBase);
}

/**
 * Get the current API base URL
 */
export function getApiBaseUrl(): string {
  if (dynamicApiBase) {
    return dynamicApiBase;
  }
  // Fallback for development
  return import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
}

/**
 * Reset to development defaults (for testing)
 */
export function resetApiBaseUrl() {
  dynamicApiBase = null;
}

// ---------------------------------------------------------------------------
// Session-expiry signalling
// ---------------------------------------------------------------------------

type UnauthorizedHandler = (info: { endpoint: string }) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Register a callback invoked when a non-auth endpoint returns HTTP 401.
 * The app shell uses this to return the user to the sign-in flow instead of
 * leaving them on a protected page that cannot load data.
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

class ApiClient {
  private get baseUrl(): string {
    return getApiBaseUrl();
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = getAccessToken();
    
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (token) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        headers,
      });
    } catch (err: any) {
      // Preserve the browser's network-level TypeError ("Failed to fetch") but
      // add context, so the UI can distinguish "backend unreachable" from an
      // application-level API error.
      const message = err?.message === 'Failed to fetch'
        ? `Failed to fetch ${endpoint} (backend unreachable at ${this.baseUrl})`
        : err?.message || 'Network request failed';
      const networkError = new Error(message);
      (networkError as any).code = 'NETWORK_UNREACHABLE';
      (networkError as any).cause = err;
      throw networkError;
    }

    if (response.status === 401 && unauthorizedHandler && !endpoint.startsWith('/auth/')) {
      unauthorizedHandler({ endpoint });
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ 
        error: 'Request failed', 
        code: 'REQUEST_FAILED' 
      }));
      throw new ApiError(response.status, error.code, error.error, error.details);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json();
  }

  // -------------------------------------------------------------------------
  // Authentication
  // -------------------------------------------------------------------------

  async login(email: string, password: string) {
    return this.request<{
      accessToken: string;
      user: {
        id: string;
        email: string;
        fullName: string;
        role: string;
        organizationId: string;
        organizationName?: string | null;
        branchId?: string | null;
        branchName?: string | null;
        avatarUrl?: string | null;
      };
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async refreshAccessToken(refreshToken: string) {
    return this.request<{ accessToken: string }>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  }

  async getCurrentUser() {
    return this.request<{
      user: {
        id: string;
        email: string;
        fullName: string;
        role: string;
        organizationId: string;
        organizationName?: string | null;
        branchId?: string | null;
        branchName?: string | null;
        avatarUrl?: string | null;
        isActive: boolean;
      };
    }>('/auth/me');
  }

  async logout(refreshToken?: string) {
    return this.request<{ message: string }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    });
  }

  // Channels
  async getChannels(params?: { page?: number; limit?: number; search?: string; archived?: boolean; branchId?: string }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[]; pagination: any }>(`/channels?${query.toString()}`);
  }

  async getChannel(id: string) {
    return this.request<{ data: any }>(`/channels/${id}`);
  }

  async createChannel(data: { name: string; description?: string; topic?: string; isPrivate?: boolean; branchId?: string }) {
    return this.request<{ data: any }>('/channels', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateChannel(id: string, data: any) {
    return this.request<{ data: any }>(`/channels/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async archiveChannel(id: string) {
    return this.request<{ data: any }>(`/channels/${id}/archive`, { method: 'POST' });
  }

  async unarchiveChannel(id: string) {
    return this.request<{ data: any }>(`/channels/${id}/unarchive`, { method: 'POST' });
  }

  async deleteChannel(id: string) {
    return this.request<{ message: string }>(`/channels/${id}`, { method: 'DELETE' });
  }

  async getChannelMembers(channelId: string) {
    return this.request<{ data: any[] }>(`/channels/${channelId}/members`);
  }

  async addChannelMember(channelId: string, userId: string) {
    return this.request<{ data: any }>(`/channels/${channelId}/members`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  }

  async removeChannelMember(channelId: string, userId: string) {
    return this.request<{ message: string }>(`/channels/${channelId}/members/${userId}`, {
      method: 'DELETE',
    });
  }

  // Conversations (DMs)
  async getConversations(params?: { page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[]; pagination: any }>(`/conversations?${query.toString()}`);
  }

  async getConversation(id: string) {
    return this.request<{ data: any }>(`/conversations/${id}`);
  }

  async createConversation(recipientId: string) {
    return this.request<{ data: any }>('/conversations', {
      method: 'POST',
      body: JSON.stringify({ recipientId }),
    });
  }

  async createGroupConversation(name: string, participantIds: string[]) {
    return this.request<{ data: any }>('/conversations/group', {
      method: 'POST',
      body: JSON.stringify({ name, participantIds }),
    });
  }

  async markConversationRead(conversationId: string, messageId: string) {
    return this.request<{ success: boolean }>(`/conversations/${conversationId}/read`, {
      method: 'POST',
      body: JSON.stringify({ messageId }),
    });
  }

  // Messages
  async getMessages(params: { 
    channelId?: string; 
    conversationId?: string; 
    recipientId?: string;
    cursor?: string;
    limit?: number;
    direction?: 'before' | 'after';
  }) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) query.append(key, String(value));
    });
    return this.request<{ data: any[]; pagination: any }>(`/messages?${query.toString()}`);
  }

  async searchMessages(params: { q: string; channelId?: string; conversationId?: string; limit?: number }) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) query.append(key, String(value));
    });
    return this.request<{ data: any[] }>(`/messages/search?${query.toString()}`);
  }

  async getMessage(id: string) {
    return this.request<{ data: any }>(`/messages/${id}`);
  }

  async sendMessage(data: {
    channelId?: string;
    conversationId?: string;
    recipientId?: string;
    content: string;
    parentId?: string;
    idempotencyKey: string;
  }) {
    return this.request<{ data: any; existing: boolean }>('/messages', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async editMessage(id: string, content: string) {
    return this.request<{ data: any }>(`/messages/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
  }

  async deleteMessage(id: string, hard = false) {
    return this.request<{ message: string }>(`/messages/${id}?hard=${hard}`, {
      method: 'DELETE',
    });
  }

  async pinMessage(id: string) {
    return this.request<{ data: any }>(`/messages/${id}/pin`, { method: 'POST' });
  }

  async unpinMessage(id: string) {
    return this.request<{ data: any }>(`/messages/${id}/pin`, { method: 'DELETE' });
  }

  async addReaction(id: string, emoji: string) {
    return this.request<{ data: any }>(`/messages/${id}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
  }

  async removeReaction(id: string, emoji: string) {
    return this.request<{ data: any }>(`/messages/${id}/reactions/${emoji}`, {
      method: 'DELETE',
    });
  }

  async getReactions(id: string) {
    return this.request<{ data: any[] }>(`/messages/${id}/reactions`);
  }

  async getThread(parentId: string, params?: { cursor?: string; limit?: number }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any }>(`/messages/${parentId}/thread?${query.toString()}`);
  }

  // Notifications
  async getNotifications(params?: { page?: number; limit?: number; unreadOnly?: boolean }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[]; pagination: any }>(`/notifications?${query.toString()}`);
  }

  async getUnreadNotificationCount() {
    return this.request<{ data: { count: number } }>('/notifications/unread-count');
  }

  async markNotificationRead(id: string) {
    return this.request<{ data: any }>(`/notifications/${id}/read`, { method: 'POST' });
  }

  async markAllNotificationsRead() {
    return this.request<{ success: boolean }>('/notifications/read-all', { method: 'POST' });
  }

  async getNotificationPreferences() {
    return this.request<{ data: any }>('/notifications/preferences');
  }

  async updateNotificationPreferences(data: any) {
    return this.request<{ data: any }>('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Attachments
  async initAttachmentUpload(data: {
    fileName: string;
    mimeType: string;
    size: number;
    checksum: string;
    channelId?: string;
    messageId?: string;
  }) {
    return this.request<{ data: any }>('/attachments/init', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async completeAttachmentUpload(id: string) {
    return this.request<{ data: any }>(`/attachments/${id}/complete`, { method: 'POST' });
  }

  async getAttachment(id: string) {
    return this.request<{ data: any }>(`/attachments/${id}`);
  }

  async downloadAttachment(id: string) {
    return this.request<{ data: { downloadUrl: string; fileName: string; mimeType: string } }>(`/attachments/${id}/download`);
  }

  async streamAttachment(id: string): Promise<Response> {
    const token = getAccessToken();
    const response = await fetch(`${this.baseUrl}/attachments/${id}/stream`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) throw new ApiError(response.status, 'DOWNLOAD_FAILED', 'Failed to stream attachment');
    return response;
  }

  async deleteAttachment(id: string) {
    return this.request<{ success: boolean }>(`/attachments/${id}`, { method: 'DELETE' });
  }

  // Meetings
  async getMeetings(params?: { channelId?: string; status?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[]; pagination: any }>(`/meetings?${query.toString()}`);
  }

  async getMeeting(id: string) {
    return this.request<{ data: any }>(`/meetings/${id}`);
  }

  async createMeeting(data: {
    channelId?: string;
    title?: string;
    meetingType: 'DIRECT' | 'GROUP' | 'CHANNEL';
    participantIds?: string[];
  }) {
    return this.request<{ data: any }>('/meetings', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async joinMeeting(id: string) {
    return this.request<{ data: any }>(`/meetings/${id}/join`, { method: 'POST' });
  }

  async leaveMeeting(id: string) {
    return this.request<{ success: boolean }>(`/meetings/${id}/leave`, { method: 'POST' });
  }

  async endMeeting(id: string) {
    return this.request<{ success: boolean }>(`/meetings/${id}/end`, { method: 'POST' });
  }

  // =========================================================
  // === CRM — CUSTOMERS =====================================
  // =========================================================

  async getCustomers(params?: {
    page?: number;
    limit?: number;
    search?: string;
    lifecycle?: 'LEAD' | 'ACTIVE' | 'INACTIVE';
    type?: 'CORPORATE' | 'INDIVIDUAL';
    branchId?: string;
    ownerId?: string;
  }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[]; pagination: any }>(`/customers?${query.toString()}`);
  }

  async getCustomer(id: string) {
    return this.request<{ data: any }>(`/customers/${id}`);
  }

  async createCustomer(data: {
    customerCode: string;
    name: string;
    kraPin?: string;
    email?: string;
    phone?: string;
    lifecycle?: string;
    type?: string;
    branchId?: string;
    leadSource?: string;
    creditLimit?: number;
    paymentTermsDays?: number;
  }) {
    return this.request<{ data: any }>('/customers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateCustomer(id: string, data: any) {
    return this.request<{ data: any }>(`/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async archiveCustomer(_id: string) {
    // NOTE (QA fix DEF-003): Server does not expose /customers/:id/archive endpoint.
    return { data: null, message: 'Not supported by server' };
  }

  async checkCustomerDuplicates(_data: {
    name?: string;
    email?: string;
    kraPin?: string;
    phone?: string;
    excludeId?: string;
  }) {
    // NOTE (QA fix DEF-003): Server does not expose /customers/check-duplicates endpoint.
    return { data: [], message: 'Not supported by server' };
  }

  // Customer contacts
  async getCustomerContacts(customerId: string) {
    return this.request<{ data: any[] }>(`/customers/${customerId}/contacts`);
  }

  async createContact(customerId: string, data: any) {
    return this.request<{ data: any }>(`/customers/${customerId}/contacts`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateContact(customerId: string, contactId: string, data: any) {
    // Server: PUT /api/customers/:customerId/contacts/:contactId
    return this.request<{ data: any }>(`/customers/${customerId}/contacts/${contactId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async archiveContact(_id: string) {
    // NOTE (QA fix DEF-003): Server does not expose individual contact archive endpoint.
    return { data: null, message: 'Not supported by server' };
  }

  async setPrimaryContact(_customerId: string, _contactId: string) {
    // NOTE (QA fix DEF-003): Server does not expose set primary contact endpoint.
    return { data: null, message: 'Not supported by server' };
  }

  // Customer activities
  async getCustomerActivities(_customerId: string, _params?: { page?: number; limit?: number }) {
    // NOTE (QA fix DEF-003): Server does not expose customer activities endpoints.
    return { data: [], message: 'Not supported by server' };
  }

  async createCustomerActivity(
    _customerId: string,
    _data: { type: string; summary: string; metadata?: any }
  ) {
    // NOTE (QA fix DEF-003): Server does not expose customer activities endpoints.
    return { data: null, message: 'Not supported by server' };
  }

  // =========================================================
  // === CRM — DEALS =========================================
  // =========================================================

  async getDeals(params?: {
    page?: number;
    limit?: number;
    search?: string;
    stage?: string;
    closeOutcome?: 'WON' | 'LOST';
    assignedToId?: string;
    customerId?: string;
    branchId?: string;
  }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[]; pagination: any }>(`/deals?${query.toString()}`);
  }

  async getDeal(id: string) {
    return this.request<{ data: any }>(`/deals/${id}`);
  }

  async createDeal(data: {
    customerId: string;
    assignedToId: string;
    title: string;
    value: number;
    currency?: string;
    stage?: string;
    winProbability?: number;
    expectedCloseDate?: string;
    source?: string;
  }) {
    return this.request<{ data: any }>('/deals', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateDeal(id: string, data: any) {
    return this.request<{ data: any }>(`/deals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async moveDealStage(
    id: string,
    data: {
      stage: string;
      probability?: number;
      closeOutcome?: 'WON' | 'LOST';
      lostReason?: string;
      lostNotes?: string;
      finalAmount?: number;
      createQuotation?: boolean;
      version?: number;
    }
  ) {
    return this.request<{ data: any }>(`/deals/${id}/stage`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async reopenDeal(id: string, data: { reason: string }) {
    return this.request<{ data: any }>(`/deals/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getDealStageHistory(id: string) {
    return this.request<{ data: any[] }>(`/deals/${id}/stage-history`);
  }

  // =========================================================
  // === CRM — TASKS =========================================
  // =========================================================

  async getTasks(params?: {
    page?: number;
    limit?: number;
    status?: string;
    priority?: string;
    assignedToId?: string;
    customerId?: string;
    dealId?: string;
    dueBefore?: string;
    dueAfter?: string;
  }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[]; pagination: any }>(`/tasks?${query.toString()}`);
  }

  async createTask(data: {
    title: string;
    description?: string;
    priority?: string;
    dueAt?: string;
    assignedToId?: string;
    customerId?: string;
    dealId?: string;
  }) {
    return this.request<{ data: any }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateTask(id: string, data: any) {
    return this.request<{ data: any }>(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }


  async completeTask(_id: string) {
    // NOTE (QA fix DEF-003): Server does not expose /tasks/:id/complete endpoint.
    // Use PUT /tasks/:id with status: 'COMPLETED' instead.
    return { data: null, message: 'Not supported by server; use updateTask with status COMPLETED' };
  }

  async snoozeTask(_id: string, _data: { snoozedUntil: string }) {
    // NOTE (QA fix DEF-003): Server does not expose /tasks/:id/snooze endpoint.
    return { data: null, message: 'Not supported by server' };
  }

  async getUpcomingTasks(params?: { limit?: number }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[] }>(`/tasks/upcoming?${query.toString()}`);
  }

  // =========================================================
  // === CRM — SALES REPS ====================================
  // =========================================================

  async getSalesRepPerformance(params?: {
    periodStart?: string;
    periodEnd?: string;
    userId?: string;
    branchId?: string;
  }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any }>(`/sales-reps/performance?${query.toString()}`);
  }

  async getQuotas(userId: string) {
    // Server: GET /api/sales-reps/quotas?userId=...
    const query = new URLSearchParams({ userId });
    return this.request<{ data: any[] }>(`/sales-reps/quotas?${query.toString()}`);
  }

  async createQuota(data: any) {
    return this.request<{ data: any }>('/sales-reps/quotas', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getCommissions(userId: string) {
    // Server: GET /api/sales-reps/commission-records?userId=...
    const query = new URLSearchParams({ userId });
    return this.request<{ data: any[] }>(`/sales-reps/commission-records?${query.toString()}`);
  }

  async calculateCommissions(data: { userId: string; periodStart: string; periodEnd: string }) {
    // Server: POST /api/sales-reps/commission-records/calculate
    return this.request<{ data: any }>('/sales-reps/commission-records/calculate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // =========================================================
  // === CRM — ANALYTICS =====================================
  // =========================================================

  async getCrmDashboard(params?: { dateRange?: string; branchId?: string; ownerId?: string }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any }>(`/crm/analytics/dashboard?${query.toString()}`);
  }

  async getCrmPipeline(params?: {
    branchId?: string;
    ownerId?: string;
    stage?: string;
    currency?: string;
  }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any }>(`/crm/analytics/pipeline?${query.toString()}`);
  }

  async getCrmRepPerformance(params?: {
    periodStart?: string;
    periodEnd?: string;
    branchId?: string;
  }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[] }>(`/crm/analytics/rep-performance?${query.toString()}`);
  }

  async getCrmCustomerAnalytics(params?: { dateRange?: string; branchId?: string }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any }>(`/crm/analytics/customers?${query.toString()}`);
  }

  // =========================================================
  // === CRM — PREMIUM =======================================
  // =========================================================

  async getSavedViews(params?: { entityType?: string }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[] }>(`/crm/premium/saved-views?${query.toString()}`);
  }

  async createSavedView(data: {
    entityType: string;
    name: string;
    filters: any;
    columns?: string[];
    sortBy?: string;
    sortOrder?: string;
    isDefault?: boolean;
    isShared?: boolean;
  }) {
    return this.request<{ data: any }>('/crm/premium/saved-views', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteSavedView(id: string) {
    return this.request<{ success: boolean }>(`/crm/premium/saved-views/${id}`, {
      method: 'DELETE',
    });
  }

  // CRM — PREMIUM: Custom Fields
  // Server routes: /crm/premium/custom-fields/definitions (GET/POST/PUT/DELETE)
  //                /crm/premium/custom-fields/values (GET/POST/PUT/DELETE)
  async getCustomFieldDefs(entityType: string) {
    const query = new URLSearchParams({ entityType });
    return this.request<{ data: any[] }>(`/crm/premium/custom-fields/definitions?${query.toString()}`);
  }

  async createCustomFieldDef(data: any) {
    return this.request<{ data: any }>('/crm/premium/custom-fields/definitions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getCustomFieldValues(entityType: string, entityId: string) {
    const query = new URLSearchParams({ entityId });
    return this.request<{ data: any[] }>(`/crm/premium/custom-fields/values?${query.toString()}`);
  }

  async setCustomFieldValue(
    entityType: string,
    entityId: string,
    data: { definitionId: string; value: any }
  ) {
    return this.request<{ data: any }>(
      '/crm/premium/custom-fields/values',
      {
        method: 'POST',
        body: JSON.stringify({ ...data, entityId }),
      }
    );
  }

  async startImport(data: {
    entityType: string;
    rows: any[];
    dryRun?: boolean;
    idempotencyKey?: string;
  }) {
    return this.request<{ data: any }>('/crm/premium/import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getImportJob(id: string) {
    return this.request<{ data: any }>(`/crm/premium/import/${id}`);
  }

  async exportCrmData(data: { entityType: string; format?: 'csv' | 'json'; filters?: any }) {
    return this.request<{ data: any }>('/crm/premium/export', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getWorkflowRules(params?: { entityType?: string; isActive?: boolean }) {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, String(value));
      });
    }
    return this.request<{ data: any[] }>(`/crm/premium/workflows/rules?${query.toString()}`);
  }

  async createWorkflowRule(data: any) {
    return this.request<{ data: any }>('/crm/premium/workflows/rules', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async toggleWorkflowRule(id: string, isActive: boolean) {
    // Server: PUT /crm/premium/workflows/rules/:id (workflowRuleUpdateSchema accepts { isActive })
    return this.request<{ data: any }>(`/crm/premium/workflows/rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ isActive }),
    });
  }

  // =========================================================
  // === PHASE 4: ACCOUNTING & FINANCIAL ENGINE ==============
  // =========================================================

  // --- Chart of Accounts ---
  async getAccounts(params?: { type?: string; search?: string; isActive?: boolean; page?: number; limit?: number }) {
    // The accounts route caps `limit` at 100, so aggregate pages when a caller
    // asks for the whole chart (e.g. limit: 500 for pickers and ledgers).
    const requested = params?.limit ?? 100;
    const pageSize = Math.min(requested, 100);
    const buildQuery = (page: number) => {
      const query = new URLSearchParams();
      Object.entries({ ...params, page, limit: pageSize }).forEach(([k, v]) => {
        if (v !== undefined) query.append(k, String(v));
      });
      return query;
    };

    const first = await this.request<{ data: any[]; pagination: any }>(`/accounts?${buildQuery(1)}`);
    const totalPages: number = first.pagination?.totalPages ?? 1;
    const pagesWanted = Math.min(totalPages, Math.ceil(requested / pageSize));
    if (pagesWanted <= 1) return first;

    const rest = await Promise.all(
      Array.from({ length: pagesWanted - 1 }, (_, i) =>
        this.request<{ data: any[]; pagination: any }>(`/accounts?${buildQuery(i + 2)}`)
      )
    );

    return {
      data: [...first.data, ...rest.flatMap((r) => r.data)],
      pagination: first.pagination,
    };
  }
  async getAccount(id: string) { return this.request<{ data: any }>(`/accounts/${id}`); }
  async createAccount(data: { accountNumber: string; name: string; type: string; subType?: string; normalBalance?: string; currency?: string; description?: string; parentId?: string; isControl?: boolean }) {
    return this.request<{ data: any }>('/accounts', { method: 'POST', body: JSON.stringify(data) });
  }
  async updateAccount(id: string, data: any) {
    return this.request<{ data: any }>(`/accounts/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  async getAccountLedger(_id: string, _params?: { from?: string; to?: string; page?: number; limit?: number }) {
    // NOTE (QA fix DEF-003): Server does not expose /accounting/accounts/:id/ledger endpoint.
    // Account ledger data is available via GET /api/journal with accountId filter.
    return { data: null, message: 'Not supported by server; use getJournals with account filter' };
  }

  // --- Journal Entries ---
  // NOTE (QA fix DEF-003): the server mounts this router at /api/journal, not
  // /api/accounting/journals, and it filters on fromDate/toDate (not from/to).
  async getJournals(params?: { status?: string; from?: string; to?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) {
      const { from, to, ...rest } = params;
      Object.entries(rest).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
      if (from !== undefined) query.append('fromDate', String(from));
      if (to !== undefined) query.append('toDate', String(to));
    }
    return this.request<{ data: any[]; pagination: any }>(`/journal?${query}`);
  }
  async getJournal(id: string) { return this.request<{ data: any }>(`/journal/${id}`); }
  async createJournal(data: { postingDate: string; description: string; lines: { accountId: string; debit?: string; credit?: string; description?: string }[]; currency?: string; exchangeRate?: string }) {
    return this.request<{ data: any }>('/journal', { method: 'POST', body: JSON.stringify(data) });
  }
  async reverseJournal(id: string, data: { reason: string; reversalDate?: string }) {
    return this.request<{ data: any }>(`/journal/${id}/reverse`, { method: 'POST', body: JSON.stringify(data) });
  }

  // --- Customer Invoices (AR) ---
  async getInvoices(params?: { status?: string; customerId?: string; from?: string; to?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/invoices?${query}`);
  }
  async getInvoice(id: string) { return this.request<{ data: any }>(`/invoices/${id}`); }
  async createInvoice(data: any) { return this.request<{ data: any }>('/invoices', { method: 'POST', body: JSON.stringify(data) }); }
  async postInvoice(id: string) { return this.request<{ data: any }>(`/invoices/${id}/post`, { method: 'POST' }); }
  async voidInvoice(id: string, data: { reason: string }) { return this.request<{ data: any }>(`/invoices/${id}/void`, { method: 'POST', body: JSON.stringify(data) }); }

  // --- Customer Payments (AR) ---
  async getCustomerPayments(params?: { status?: string; customerId?: string; from?: string; to?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/payments?${query}`);
  }
  async createCustomerPayment(data: any) { return this.request<{ data: any }>('/payments', { method: 'POST', body: JSON.stringify(data) }); }
  async reverseCustomerPayment(id: string, data: { reason: string }) { return this.request<{ data: any }>(`/payments/${id}/reverse`, { method: 'POST', body: JSON.stringify(data) }); }

  // --- Credit Notes (AR) ---
  async getCreditNotes(params?: { status?: string; customerId?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/credit-notes?${query}`);
  }
  async createCreditNote(data: any) { return this.request<{ data: any }>('/credit-notes', { method: 'POST', body: JSON.stringify(data) }); }

  // --- Supplier Bills (AP) ---
  async getSupplierBills(params?: { status?: string; supplierId?: string; from?: string; to?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/suppliers/bills?${query}`);
  }
  async getSupplierBill(id: string) { return this.request<{ data: any }>(`/suppliers/bills/${id}`); }
  async createSupplierBill(data: any) { return this.request<{ data: any }>('/suppliers/bills', { method: 'POST', body: JSON.stringify(data) }); }
  async postSupplierBill(id: string) { return this.request<{ data: any }>(`/suppliers/bills/${id}/post`, { method: 'POST' }); }

  // --- Supplier Payments (AP) ---
  async getSupplierPayments(params?: { status?: string; supplierId?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/suppliers/payments?${query}`);
  }
  async createSupplierPayment(data: any) { return this.request<{ data: any }>('/suppliers/payments', { method: 'POST', body: JSON.stringify(data) }); }
  async reverseSupplierPayment(id: string, data: { reason: string }) { return this.request<{ data: any }>(`/suppliers/payments/${id}/reverse`, { method: 'POST', body: JSON.stringify(data) }); }

  // --- Bank Accounts & Reconciliation ---
  async getBankAccounts(params?: { page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/accounting/bank-accounts?${query}`);
  }
  async createBankAccount(data: any) { return this.request<{ data: any }>('/accounting/bank-accounts', { method: 'POST', body: JSON.stringify(data) }); }
  async getBankStatements(params?: { page?: number; limit?: number; bankAccountId?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/accounting/bank-statements?${query}`);
  }
  async importBankStatement(data: {
    bankAccountId: string;
    fileName?: string | null;
    format?: string;
    statementFrom: string;
    statementTo: string;
    openingBalance: string;
    closingBalance: string;
    content: string;
  }) {
    return this.request<{ data: any; message?: string }>('/accounting/bank-statements/import', { method: 'POST', body: JSON.stringify(data) });
  }
  async getBankReconciliations(params?: { page?: number; limit?: number; bankAccountId?: string; status?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/accounting/bank-reconciliation?${query}`);
  }
  async createBankReconciliation(data: {
    bankAccountId: string;
    statementId?: string | null;
    periodStart: string;
    periodEnd: string;
    statementClosingBalance: string;
    preparedBy?: string | null;
  }) {
    return this.request<{ data: any }>('/accounting/bank-reconciliation', { method: 'POST', body: JSON.stringify(data) });
  }
  async autoMatchReconciliation(id: string) {
    return this.request<{ data: { matched: number; unmatched: number }; message?: string }>(`/accounting/bank-reconciliation/${id}/auto-match`, { method: 'POST' });
  }
  async finalizeReconciliation(id: string) {
    return this.request<{ data: any; message?: string }>(`/accounting/bank-reconciliation/${id}/finalize`, { method: 'POST' });
  }
  // Server does not expose individual statement line match/unmatch endpoints;
  // batch auto-matching is available via autoMatchReconciliation. Fail explicitly
  // rather than silently returning null.
  async matchStatementLine(_statementLineId: string, _data: { paymentId?: string; journalId?: string }): Promise<never> {
    throw new UnsupportedOperationError(
      'Manual bank statement line matching is not supported by the server; use autoMatchReconciliation.'
    );
  }
  async unmatchStatementLine(_statementLineId: string): Promise<never> {
    throw new UnsupportedOperationError(
      'Manual bank statement line unmatching is not supported by the server.'
    );
  }

  // --- M-Pesa ---
  async getMpesaTransactions(params?: { status?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/accounting/mpesa?${query}`);
  }
  async linkMpesaToPayment(id: string, paymentId: string) {
    return this.request<{ data: any; message?: string }>(`/accounting/mpesa/${id}/link-payment`, { method: 'POST', body: JSON.stringify({ paymentId }) });
  }
  // Server has no /accounting/mpesa/stk-push endpoint. Fail explicitly rather than
  // silently returning null or simulating a payment initiation.
  async initiateMpesaStk(_data: { phone: string; amount: string; invoiceId?: string; accountRef?: string }): Promise<never> {
    throw new UnsupportedOperationError(
      'M-Pesa STK push initiation is not supported by the server; use the M-Pesa callback flow.'
    );
  }

  // --- Fiscal Years & Periods ---
  async getFiscalYears(params?: { page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[] }>(`/accounting/fiscal-years?${query}`);
  }
  async createFiscalYear(data: { name: string; startDate: string; endDate: string }) { return this.request<{ data: any }>('/accounting/fiscal-years', { method: 'POST', body: JSON.stringify(data) }); }
  async getPeriods(params?: { fiscalYearId?: string; status?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[] }>(`/accounting/periods?${query}`);
  }
  async softClosePeriod(periodId: string) { return this.request<{ data: any }>(`/accounting/periods/${periodId}/soft-close`, { method: 'POST' }); }
  async closePeriod(periodId: string) { return this.request<{ data: any }>(`/accounting/periods/${periodId}/close`, { method: 'POST' }); }
  async reopenPeriod(periodId: string, data: { reason: string }) { return this.request<{ data: any }>(`/accounting/periods/${periodId}/reopen`, { method: 'POST', body: JSON.stringify(data) }); }

  // --- Tax Codes ---
  async getTaxCodes(params?: { kind?: string; isActive?: boolean }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[] }>(`/accounting/tax-codes?${query}`);
  }
  async createTaxCode(data: any) { return this.request<{ data: any }>('/accounting/tax-codes', { method: 'POST', body: JSON.stringify(data) }); }
  async getVatSummary(params?: { from?: string; to?: string; periodId?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/vat-summary?${query}`);
  }

  // --- FX Rates ---
  // NOTE (QA fix DEF-003): the server route is /accounting/exchange-rates and it
  // filters on currency codes (from/to), not dates. The response exposes
  // `source` and `createdAt`, not `rateType`/`capturedAt`.
  async getFxRates(params?: { currency?: string; toCurrency?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams();
    if (params?.currency) query.append('from', params.currency);
    if (params?.toCurrency) query.append('to', params.toCurrency);
    if (params?.page !== undefined) query.append('page', String(params.page));
    if (params?.limit !== undefined) query.append('limit', String(params.limit));
    return this.request<{ data: any[] }>(`/accounting/exchange-rates?${query}`);
  }
  async captureRate(data: { currency: string; rateValue: string; rateDate: string; rateType?: string }) {
    // Translate the UI form shape into the server's exchangeRateSchema.
    return this.request<{ data: any }>('/accounting/exchange-rates', {
      method: 'POST',
      body: JSON.stringify({
        fromCurrency: data.currency,
        toCurrency: 'KES',
        rate: data.rateValue,
        rateDate: data.rateDate,
        source: data.rateType || 'CBK',
      }),
    });
  }
  async runFxRevaluation(data: { revaluationDate: string }) { return this.request<{ data: any }>('/accounting/reports/fx-revaluation', { method: 'POST', body: JSON.stringify(data) }); }

  // --- Budgets ---
  async getBudgets(params?: { fiscalYearId?: string; status?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[] }>(`/accounting/budgets?${query}`);
  }
  async createBudget(data: any) { return this.request<{ data: any }>('/accounting/budgets', { method: 'POST', body: JSON.stringify(data) }); }
  async approveBudget(id: string, data: { notes?: string }) { return this.request<{ data: any }>(`/accounting/budgets/${id}/approve`, { method: 'POST', body: JSON.stringify(data) }); }

  // --- Financial Reports ---
  // NOTE (QA fix DEF-003): the server route is /accounting/reports/profit-and-loss
  // (not /accounting/reports/profit-loss), and it takes `from`/`to` query params.
  async getTrialBalance(params?: { from?: string; to?: string; periodId?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/trial-balance?${query}`);
  }
  async getProfitAndLoss(params?: { from?: string; to?: string; periodId?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/profit-and-loss?${query}`);
  }
  async getBalanceSheet(params?: { asOf?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/balance-sheet?${query}`);
  }
  async getCashFlow(params?: { from?: string; to?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/cash-flow?${query}`);
  }
  async getArAgeing(params?: { asOf?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/ar-ageing?${query}`);
  }
  async getApAgeing(params?: { asOf?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/ap-ageing?${query}`);
  }
  async getBudgetVariance(params?: { fiscalYearId?: string }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/accounting/reports/budget-variance?${query}`);
  }

  // =========================================================
  // === PHASE 5: ERP — PRODUCTS ============================
  // =========================================================

  async getProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    lowStock?: boolean;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/products?${query.toString()}`);
  }

  async getProduct(id: string) {
    return this.request<{ data: any }>(`/products/${id}`);
  }

  async createProduct(data: {
    sku: string;
    barcode?: string;
    name: string;
    description?: string;
    uom?: string;
    costPrice: number;
    sellingPrice: number;
    taxClassification?: 'STANDARD_16' | 'ZERO_RATED' | 'EXEMPT' | 'WITHHOLDING';
    reorderLevel?: number;
  }) {
    return this.request<{ data: any }>('/products', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateProduct(id: string, data: {
    sku?: string;
    barcode?: string;
    name?: string;
    description?: string;
    uom?: string;
    costPrice?: number;
    sellingPrice?: number;
    taxClassification?: 'STANDARD_16' | 'ZERO_RATED' | 'EXEMPT' | 'WITHHOLDING';
    reorderLevel?: number;
  }) {
    return this.request<{ data: any }>(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteProduct(id: string) {
    return this.request<{ message: string }>(`/products/${id}`, { method: 'DELETE' });
  }

  // =========================================================
  // === PHASE 5: ERP — WAREHOUSES ==========================
  // =========================================================

  async getWarehouses(params?: {
    page?: number;
    limit?: number;
    search?: string;
    branchId?: string;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/warehouses?${query.toString()}`);
  }

  async getWarehouse(id: string) {
    return this.request<{ data: any }>(`/warehouses/${id}`);
  }

  async createWarehouse(data: {
    branchId: string;
    name: string;
    code: string;
    location?: string;
  }) {
    return this.request<{ data: any }>('/warehouses', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateWarehouse(id: string, data: {
    branchId?: string;
    name?: string;
    code?: string;
    location?: string;
  }) {
    return this.request<{ data: any }>(`/warehouses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteWarehouse(id: string) {
    return this.request<{ message: string }>(`/warehouses/${id}`, { method: 'DELETE' });
  }

  // =========================================================
  // === PHASE 5: ERP — INVENTORY (Stock Levels & Movements) =
  // =========================================================

  async getStockLevels(params?: {
    page?: number;
    limit?: number;
    productId?: string;
    warehouseId?: string;
    lowStock?: boolean;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/inventory/stock-levels?${query.toString()}`);
  }

  async getStockMovements(params?: {
    page?: number;
    limit?: number;
    productId?: string;
    warehouseId?: string;
    movementType?: 'RECEIPT' | 'ISSUE' | 'TRANSFER' | 'ADJUSTMENT' | 'RETURN';
    fromDate?: string;
    toDate?: string;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/inventory/movements?${query.toString()}`);
  }

  async getStockMovement(id: string) {
    return this.request<{ data: any }>(`/inventory/movements/${id}`);
  }

  async createStockMovement(data: {
    productId: string;
    warehouseId: string;
    movementType: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RETURN';
    quantity: number;
    unitCost?: number;
    referenceDocument?: string;
    notes?: string;
    idempotencyKey?: string;
  }) {
    return this.request<{ data: any; stockLevel: any }>('/inventory/movements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async transferStock(data: {
    productId: string;
    fromWarehouseId: string;
    toWarehouseId: string;
    quantity: number;
    unitCost?: number;
    referenceDocument?: string;
    notes?: string;
    idempotencyKey?: string;
  }) {
    return this.request<{
      data: { outMovement: any; inMovement: any };
      fromStockLevel: any;
      toStockLevel: any;
    }>('/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async reserveStock(data: {
    sourceType: 'SALES_ORDER' | 'PURCHASE_ORDER' | 'PRODUCTION_ORDER' | 'MANUAL';
    sourceDocumentId: string;
    sourceLineId?: string;
    productId: string;
    warehouseId: string;
    binId?: string;
    quantity: number;
    idempotencyKey?: string;
  }) {
    return this.request<{ data: any }>('/inventory/reserve', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async releaseReservation(reservationId: string, releaseReason: string) {
    return this.request<{ data: any }>(`/inventory/reservations/${reservationId}/release`, {
      method: 'POST',
      body: JSON.stringify({ releaseReason }),
    });
  }

  async getInventoryValuation(productId: string, warehouseId: string) {
    return this.request<{ data: any }>(`/inventory/valuation?productId=${productId}&warehouseId=${warehouseId}`);
  }

  async generateReorderSuggestions() {
    return this.request<{ data: any }>('/inventory/reorder-suggestions/generate', {
      method: 'POST',
    });
  }

  // =========================================================
  // === PHASE 5: ERP — SALES ORDERS ========================
  // =========================================================

  async getSalesOrders(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: 'DRAFT' | 'CONFIRMED' | 'PROCESSING' | 'DISPATCHED' | 'COMPLETED' | 'CANCELLED';
    customerId?: string;
    branchId?: string;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/sales-orders?${query.toString()}`);
  }

  async getSalesOrder(id: string) {
    return this.request<{ data: any }>(`/sales-orders/${id}`);
  }

  async createSalesOrder(data: {
    quotationId?: string;
    customerId: string;
    orderNumber: string;
    totalAmount: number;
    items: Array<{
      productId: string;
      quantity: number;
      unitPrice: number;
      taxRate?: number;
    }>;
  }) {
    return this.request<{ data: any }>('/sales-orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateSalesOrder(id: string, data: {
    quotationId?: string | null;
    customerId?: string;
    orderNumber?: string;
    orderStatus?: 'DRAFT' | 'CONFIRMED' | 'PROCESSING' | 'DISPATCHED' | 'COMPLETED' | 'CANCELLED';
    totalAmount?: number;
    items?: Array<{
      productId: string;
      quantity: number;
      unitPrice: number;
      taxRate?: number;
    }>;
  }) {
    return this.request<{ data: any }>(`/sales-orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteSalesOrder(id: string) {
    return this.request<{ message: string }>(`/sales-orders/${id}`, { method: 'DELETE' });
  }

  async dispatchSalesOrder(id: string) {
    return this.request<{ data: any; message: string }>(`/sales-orders/${id}/dispatch`, {
      method: 'POST',
    });
  }

  // =========================================================
  // === PHASE 5: ERP — PURCHASE ORDERS =====================
  // =========================================================

  async getPurchaseOrders(params?: {
    page?: number;
    limit?: number;
    search?: string;
    supplierId?: string;
    branchId?: string;
    isApproved?: boolean;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/purchase-orders?${query.toString()}`);
  }

  async getPurchaseOrder(id: string) {
    return this.request<{ data: any }>(`/purchase-orders/${id}`);
  }

  async createPurchaseOrder(data: {
    branchId: string;
    supplierId: string;
    poNumber: string;
    orderDate: string;
    totalAmount: number;
    isApproved?: boolean;
  }) {
    return this.request<{ data: any }>('/purchase-orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updatePurchaseOrder(id: string, data: {
    branchId?: string;
    supplierId?: string;
    poNumber?: string;
    orderDate?: string;
    totalAmount?: number;
    isApproved?: boolean;
  }) {
    return this.request<{ data: any }>(`/purchase-orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async approvePurchaseOrder(id: string) {
    return this.request<{ data: any; message: string }>(`/purchase-orders/${id}/approve`, {
      method: 'POST',
    });
  }

  async deletePurchaseOrder(id: string) {
    return this.request<{ message: string }>(`/purchase-orders/${id}`, { method: 'DELETE' });
  }

  // =========================================================
  // === PHASE 5: ERP — SUPPLIERS ===========================
  // =========================================================

  async getSuppliers(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/suppliers?${query.toString()}`);
  }

  async getSupplier(id: string) {
    return this.request<{ data: any }>(`/suppliers/${id}`);
  }

  async createSupplier(data: {
    name: string;
    kraPin?: string;
    email?: string;
    phone?: string;
    paymentTermsDays?: number;
  }) {
    return this.request<{ data: any }>('/suppliers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateSupplier(id: string, data: {
    name?: string;
    kraPin?: string;
    email?: string;
    phone?: string;
    paymentTermsDays?: number;
  }) {
    return this.request<{ data: any }>(`/suppliers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteSupplier(id: string) {
    return this.request<{ message: string }>(`/suppliers/${id}`, { method: 'DELETE' });
  }

  // =========================================================
  // === PHASE 5: ERP — PROCUREMENT (GRN & 3-Way Match) =====
  // =========================================================

  async getGRNs() {
    return this.request<{ success: boolean; data: any[] }>('/procurement/grns');
  }

  async createGRN(data: {
    branchId?: string;
    purchaseOrderId: string;
    supplierId: string;
    receivedDate: string;
    warehouseId: string;
    notes?: string;
    items: Array<{
      purchaseOrderItemId?: string;
      productId: string;
      orderedQty: number;
      receivedQty: number;
      acceptedQty: number;
      rejectedQty: number;
      unitCost: number;
      landedCost?: number;
      batchId?: string;
      serialNumbers?: string[];
      expiryDate?: string;
      binId?: string;
    }>;
  }) {
    return this.request<{ success: boolean; data: any }>('/procurement/grns', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async approveGRN(grnId: string, itemApprovals: Array<{
    grnItemId: string;
    acceptedQty: number;
    rejectedQty: number;
    inspectionStatus: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'PARTIAL';
    rejectionReason?: string;
  }>) {
    return this.request<{ success: boolean; data: any }>(`/procurement/grns/${grnId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ itemApprovals }),
    });
  }

  async runThreeWayMatch(data: {
    supplierBillId: string;
    purchaseOrderId: string;
    grnId: string;
    priceTolerance?: number;
    qtyTolerance?: number;
  }) {
    return this.request<{ success: boolean; data: any }>('/procurement/three-way-match', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // =========================================================
  // === PHASE 5: ERP — DEPARTMENTS =========================
  // =========================================================

  async getDepartments(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/departments?${query.toString()}`);
  }

  async getDepartment(id: string) {
    return this.request<{ data: any }>(`/departments/${id}`);
  }

  async createDepartment(data: { name: string }) {
    return this.request<{ data: any }>('/departments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateDepartment(id: string, data: { name?: string }) {
    return this.request<{ data: any }>(`/departments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteDepartment(id: string) {
    return this.request<{ message: string }>(`/departments/${id}`, { method: 'DELETE' });
  }

  // =========================================================
  // === PHASE 5: ERP — EMPLOYEES ===========================
  // =========================================================

  async getEmployees(params?: {
    page?: number;
    limit?: number;
    search?: string;
    departmentId?: string;
    isActive?: boolean;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/employees?${query.toString()}`);
  }

  async getEmployee(id: string) {
    return this.request<{ data: any }>(`/employees/${id}`);
  }

  async createEmployee(data: {
    userId: string;
    departmentId: string;
    employeeCode: string;
    nationalId?: string;
    kraPin?: string;
    nssfNumber?: string;
    nhifNumber?: string;
    basicSalary: number;
    hireDate: string;
    isActive?: boolean;
  }) {
    return this.request<{ data: any }>('/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateEmployee(id: string, data: {
    departmentId?: string;
    employeeCode?: string;
    nationalId?: string;
    kraPin?: string;
    nssfNumber?: string;
    nhifNumber?: string;
    basicSalary?: number;
    hireDate?: string;
    isActive?: boolean;
  }) {
    return this.request<{ data: any }>(`/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteEmployee(id: string) {
    return this.request<{ message: string }>(`/employees/${id}`, { method: 'DELETE' });
  }

  // =========================================================
  // === PHASE 5: ERP — PAYROLL =============================
  // =========================================================

  async getPayrollRuns(params?: {
    page?: number;
    limit?: number;
    year?: number;
    isApproved?: boolean;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/payroll?${query.toString()}`);
  }

  async getPayrollRun(id: string) {
    return this.request<{ data: any }>(`/payroll/${id}`);
  }

  async createPayrollRun(data: { month: number; year: number }) {
    return this.request<{ data: any }>('/payroll', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async createPayslips(payrollRunId: string, payslips: Array<{
    employeeId: string;
    basicSalary: number;
    allowances: number;
    grossPay: number;
    payeTax: number;
    nssfDeduction: number;
    nhifDeduction: number;
    housingLevy: number;
    netPay: number;
  }>) {
    return this.request<{ data: any; message: string }>(`/payroll/${payrollRunId}/payslips`, {
      method: 'POST',
      body: JSON.stringify({ payslips }),
    });
  }

  async approvePayrollRun(id: string) {
    return this.request<{ data: any; message: string }>(`/payroll/${id}/approve`, {
      method: 'POST',
    });
  }

  async getPayslip(payrollRunId: string, employeeId: string) {
    return this.request<{ data: any }>(`/payroll/${payrollRunId}/payslip/${employeeId}`);
  }

  // =========================================================
  // === PHASE 5.4: ERP — SALES RETURNS & RMA =================
  // =========================================================

  async getSalesReturns(params?: {
    page?: number;
    limit?: number;
    status?: 'DRAFT' | 'PENDING_INSPECTION' | 'INSPECTED' | 'APPROVED' | 'REJECTED' | 'RESTOCKED' | 'QUARANTINED' | 'CANCELLED';
    customerId?: string;
    salesOrderId?: string;
    salesInvoiceId?: string;
    shipmentId?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/sales-returns?${query.toString()}`);
  }

  async getSalesReturn(id: string) {
    return this.request<{ data: any }>(`/sales-returns/${id}`);
  }

  async createSalesReturn(data: {
    salesOrderId?: string;
    salesInvoiceId?: string;
    shipmentId?: string;
    customerId: string;
    warehouseId: string;
    reason: string;
    lines: Array<{
      salesOrderLineId?: string;
      salesInvoiceLineId?: string;
      productId: string;
      quantity: number;
      unitPrice: number;
      taxRate?: number;
      condition: 'ACCEPTABLE' | 'DAMAGED' | 'EXPIRED' | 'WRONG_ITEM' | 'MISSING_COMPONENTS';
      disposition: 'RESTOCK' | 'QUARANTINE' | 'SCRAP' | 'RETURN_TO_SUPPLIER';
      batchId?: string;
      serialNumbers?: string[];
      notes?: string;
    }>;
    notes?: string;
  }) {
    return this.request<{ data: any; message: string }>('/sales-returns', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateSalesReturn(id: string, data: {
    status?: 'DRAFT' | 'PENDING_INSPECTION' | 'INSPECTED' | 'APPROVED' | 'REJECTED' | 'RESTOCKED' | 'QUARANTINED' | 'CANCELLED';
    receivedAt?: string | null;
    inspectedAt?: string | null;
    inspectedBy?: string | null;
    notes?: string | null;
  }) {
    return this.request<{ data: any; message: string }>(`/sales-returns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async submitSalesReturn(id: string) {
    return this.request<{ data: any; message: string }>(`/sales-returns/${id}/submit`, {
      method: 'POST',
    });
  }

  async inspectSalesReturn(id: string, data: {
    lines: Array<{
      id: string;
      condition: 'ACCEPTABLE' | 'DAMAGED' | 'EXPIRED' | 'WRONG_ITEM' | 'MISSING_COMPONENTS';
      disposition: 'RESTOCK' | 'QUARANTINE' | 'SCRAP' | 'RETURN_TO_SUPPLIER';
      restockQuantity: number;
      quarantineQuantity: number;
      scrapQuantity: number;
      notes?: string;
    }>;
    inspectedBy: string;
  }) {
    return this.request<{ data: any; message: string }>(`/sales-returns/${id}/inspect`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async approveSalesReturn(id: string) {
    return this.request<{ data: any; meta: { inventoryMovements: string[] }; message: string }>(`/sales-returns/${id}/approve`, {
      method: 'POST',
    });
  }

  async linkCreditNote(id: string, creditNoteId: string) {
    return this.request<{ data: any; message: string }>(`/sales-returns/${id}/link-credit-note`, {
      method: 'POST',
      body: JSON.stringify({ creditNoteId }),
    });
  }

  async cancelSalesReturn(id: string) {
    return this.request<{ data: any; message: string }>(`/sales-returns/${id}/cancel`, {
      method: 'POST',
    });
  }

  // =========================================================
  // === PHASE 5.7: HR — ATTENDANCE ==========================
  // =========================================================

  async getAttendanceRecords(params?: {
    employeeId?: string;
    startDate?: string;
    endDate?: string;
    status?: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE' | 'ABSENT' | 'HOLIDAY' | 'REMOTE';
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/attendance?${query.toString()}`);
  }

  async getAttendanceRecord(id: string) {
    return this.request<{ data: any }>(`/attendance/${id}`);
  }

  async clockIn() {
    return this.request<{ data: any; message: string }>('/attendance/clock-in', {
      method: 'POST',
    });
  }

  async clockOut() {
    return this.request<{ data: any; message: string }>('/attendance/clock-out', {
      method: 'POST',
    });
  }

  async createManualAttendance(data: {
    employeeId: string;
    date: string;
    status: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE' | 'ABSENT' | 'HOLIDAY' | 'REMOTE';
    notes?: string;
  }) {
    return this.request<{ data: any; message: string }>('/attendance/manual', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async correctAttendanceRecord(id: string, data: {
    status?: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ON_LEAVE' | 'ABSENT' | 'HOLIDAY' | 'REMOTE';
    clockIn?: string | null;
    clockOut?: string | null;
    workedMinutes?: number | null;
    notes?: string | null;
    correctionReason: string;
  }) {
    return this.request<{ data: any; message: string }>(`/attendance/${id}/correct`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async getAttendanceSummary(params: {
    employeeId?: string;
    startDate: string;
    endDate: string;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any }>(`/attendance/summary?${query.toString()}`);
  }

  // =========================================================
  // === PHASE 5.7: HR — LEAVE TYPES =========================
  // =========================================================

  async getLeaveTypes(params?: {
    isActive?: boolean;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/leave/leave-types?${query.toString()}`);
  }

  async getLeaveType(id: string) {
    return this.request<{ data: any }>(`/leave/leave-types/${id}`);
  }

  async createLeaveType(data: {
    code: string;
    name: string;
    annualEntitlementDays?: number;
    isPaid?: boolean;
    requiresApproval?: boolean;
    isActive?: boolean;
  }) {
    return this.request<{ data: any; message: string }>('/leave/leave-types', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateLeaveType(id: string, data: {
    code?: string;
    name?: string;
    annualEntitlementDays?: number;
    isPaid?: boolean;
    requiresApproval?: boolean;
    isActive?: boolean;
  }) {
    return this.request<{ data: any; message: string }>(`/leave/leave-types/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteLeaveType(id: string) {
    return this.request<{ message: string }>(`/leave/leave-types/${id}`, { method: 'DELETE' });
  }

  // =========================================================
  // === PHASE 5.7: HR — LEAVE BALANCES ======================
  // =========================================================

  async getLeaveBalances(params?: {
    employeeId?: string;
    year?: number;
    leaveTypeId?: string;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/leave/leave-balances?${query.toString()}`);
  }

  // =========================================================
  // === PHASE 5.7: HR — LEAVE REQUESTS ======================
  // =========================================================

  async getLeaveRequests(params?: {
    employeeId?: string;
    status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
    leaveTypeId?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/leave/leave-requests?${query.toString()}`);
  }

  async getLeaveRequest(id: string) {
    return this.request<{ data: any }>(`/leave/leave-requests/${id}`);
  }

  async createLeaveRequest(data: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    reason?: string;
  }) {
    return this.request<{ data: any; message: string }>('/leave/leave-requests', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async approveLeaveRequest(id: string) {
    return this.request<{ data: any; message: string }>(`/leave/leave-requests/${id}/approve`, {
      method: 'POST',
    });
  }

  async rejectLeaveRequest(id: string, decisionNotes?: string) {
    return this.request<{ data: any; message: string }>(`/leave/leave-requests/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ decisionNotes }),
    });
  }

  async cancelLeaveRequest(id: string) {
    return this.request<{ data: any; message: string }>(`/leave/leave-requests/${id}/cancel`, {
      method: 'POST',
    });
  }

  // =========================================================
  // === PHASE 5.7: HR — LEAVE ADJUSTMENTS ===================
  // =========================================================

  async getLeaveAdjustments(params?: {
    employeeId?: string;
    leaveTypeId?: string;
    year?: number;
    type?: 'ACCRUAL' | 'USAGE' | 'CARRY_FORWARD' | 'ADJUSTMENT' | 'EXPIRY' | 'REVERSAL';
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams();
    if (params) Object.entries(params).forEach(([k, v]) => v !== undefined && query.append(k, String(v)));
    return this.request<{ data: any[]; pagination: any }>(`/leave/leave-adjustments?${query.toString()}`);
  }

  async createLeaveAdjustment(data: {
    leaveBalanceId: string;
    employeeId: string;
    leaveTypeId: string;
    type: 'ACCRUAL' | 'USAGE' | 'CARRY_FORWARD' | 'ADJUSTMENT' | 'EXPIRY' | 'REVERSAL';
    days: number;
    reason?: string;
    referenceType?: string;
    referenceId?: string;
  }) {
    return this.request<{ data: any; message: string }>('/leave/leave-adjustments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public message: string,
    public details?: any
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class UnsupportedOperationError extends ApiError {
  constructor(message: string) {
    super(501, 'UNSUPPORTED_OPERATION', message);
    this.name = 'UnsupportedOperationError';
  }
}

export const apiClient = new ApiClient();