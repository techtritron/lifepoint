export type MeetChatMessage = {
  id: string;
  text: string;
  senderName: string;
  fromStaff: boolean;
  at: number;
};

export type MeetReactionBurst = {
  id: string;
  emoji: string;
  senderName: string;
  fromStaff: boolean;
  at: number;
};

export const MEET_REACTION_EMOJIS = ['👍', '👏', '❤️', '😂', '😮', '🎉', '🙏', '✨'] as const;
