export type User = {
  id: string;
  displayName: string;
  username?: string | null;
  email: string | null;
  phone?: string | null;
};

export type Conversation = {
  id: string;
  kind: string;
  title: string | null;
  last_body: string | null;
  last_at: string | null;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  sender_name: string;
};
