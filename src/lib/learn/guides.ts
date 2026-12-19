/* ------------------------------------------------------------------ */
/*  Learn: the guides                                                  */
/*                                                                     */
/*  One guide per page or feature. A page tour (`lib/tours`) points at */
/*  what's on screen; a guide explains how to work with it and how to  */
/*  get the most from it, so the two link to each other.               */
/*                                                                     */
/*  Everything here describes the product as built. When a feature     */
/*  changes, change its guide in the same commit.                      */
/* ------------------------------------------------------------------ */

export type TrackId = "start" | "work" | "talk" | "company" | "you" | "run";

export interface Track {
  id: TrackId;
  title: string;
  blurb: string;
}

export const TRACKS: Track[] = [
  { id: "start", title: "Start here", blurb: "Get set up, then learn the page you'll open every morning." },
  { id: "work", title: "Run the work", blurb: "Projects, tasks, files and the calendar that holds them together." },
  { id: "talk", title: "Talk to people", blurb: "Messages, calls, and a written record of what was said." },
  { id: "company", title: "Run the company", blurb: "Your people, your requests and your important documents." },
  { id: "you", title: "Make it yours", blurb: "How you look to your team, and how OrbitOS behaves for you." },
  { id: "run", title: "Manage the workspace", blurb: "For Internal Management: access, structure and your plan." },
];

export interface GuideSection {
  title: string;
  intro?: string;
  /** Numbered, in order. */
  steps?: string[];
  /** Named facts, in no particular order. */
  points?: { label: string; body: string }[];
}

export interface Guide {
  slug: string;
  track: TrackId;
  title: string;
  summary: string;
  minutes: number;
  /** The page this guide is about. */
  href: string;
  /** The page tour to run there, when the page has one that can start from `href`. */
  tourId?: string;
  /** Shown under the title when only some people can use this. */
  audience?: string;
  sections: GuideSection[];
  /** How to get the most from it. */
  habits: string[];
  related: string[];
}

export const GUIDES: Guide[] = [
  {
    slug: "first-day",
    track: "start",
    title: "Your first day",
    summary: "Five small jobs that make OrbitOS useful to you and help your team find you.",
    minutes: 5,
    href: "/profile",
    sections: [
      {
        title: "Set yourself up",
        intro: "Do these once. They take about five minutes and everything after them works better.",
        steps: [
          "Click your picture in the top right to open your profile.",
          "Add a photo and a banner. You can crop and zoom each one before it saves.",
          "Fill in your name, title and a short bio, then save.",
          "Open Settings with the gear and choose your theme and clock.",
          "Under Notifications, check that the emails and sounds suit how you work.",
        ],
      },
      {
        title: "Learn your way around",
        points: [
          { label: "The icon row", body: "Each icon at the top is a main page. Hover one to see its name. The bolder icon is the page you're on." },
          { label: "The help button", body: "Click the question mark and choose Show me around for a walkthrough of the page you're on. Each page also runs its own the first time you open it." },
          { label: "This page", body: "Click the question mark and choose Learn to come back to these guides at any time." },
        ],
      },
      {
        title: "Do one real thing",
        intro: "You'll learn faster by doing one small piece of real work than by reading every guide.",
        steps: [
          "Open Messages and say hello in Town Hall.",
          "Open Dashboard and find the tasks waiting on you under Coming up.",
          "Open one of those tasks and move it to In Progress.",
        ],
      },
    ],
    habits: [
      "Use a clear photo. Your picture appears beside your tasks, messages and calls, so it's how people find you quickly.",
      "Turn on device notifications on the phone you carry, so calls and messages reach you when OrbitOS isn't open.",
      "Install OrbitOS on your phone from your browser's menu. It opens like an app, without the browser around it.",
    ],
    related: ["dashboard", "profile", "settings"],
  },
  {
    slug: "dashboard",
    track: "start",
    title: "The Dashboard",
    summary: "Your morning page. It shows what needs attention today, so you don't have to go looking.",
    minutes: 6,
    href: "/dashboard",
    tourId: "dashboard",
    sections: [
      {
        title: "Read it from the top down",
        intro: "The page is ordered by how soon you need to act.",
        points: [
          { label: "Header", body: "A greeting, the time, and one line on how the workspace is doing today." },
          { label: "Coming up", body: "Tasks sorted into overdue, today, this week and later. Empty groups fold away so the others get the room." },
          { label: "Health and Attention", body: "Health shows how much work is on track. Attention counts what is overdue, blocked or unassigned across every project." },
          { label: "Right now", body: "Needs you lists work waiting on you, Team load shows who has room, and Projects at risk flags what's slipping." },
          { label: "Overview", body: "Weekly progress, wins and personal metrics, folded away because they're for a weekly look." },
        ],
      },
      {
        title: "A five-minute morning routine",
        steps: [
          "Open Coming up and switch it to Mine.",
          "Deal with anything overdue first: finish it, move its date, or mark it blocked.",
          "Check Needs you for work that's waiting on you.",
          "Look at today's meetings so nothing catches you out.",
          "Switch to Everyone and scan for anything your team might need help with.",
        ],
      },
      {
        title: "What the health labels mean",
        intro: "Every project gets one verdict, worked out the same way wherever you see it. Overdue and blocked tasks pull the score down.",
        points: [
          { label: "Healthy", body: "A score of 75 or more. Nothing needs you." },
          { label: "Watch", body: "A score from 40 to 74. Look at what's overdue or stuck before it grows." },
          { label: "At Risk", body: "A score under 40. This project needs a decision today." },
        ],
      },
    ],
    habits: [
      "Keep due dates honest. The Dashboard only knows what tasks tell it, so a stale date gives you a false alarm.",
      "Mark stuck work as blocked instead of leaving it quiet. It then shows up here, where someone can unblock it.",
      "Use Team load before you assign more work. Overdue tasks count more heavily, so a busy label means more than a long list.",
      "Open Overview once a week to review wins and progress, then fold it away again.",
    ],
    related: ["tasks", "projects", "calendar"],
  },
  {
    slug: "projects",
    track: "work",
    title: "Projects",
    summary: "Everything in OrbitOS hangs off a project. Here's how to set one up and keep it healthy.",
    minutes: 6,
    href: "/projects",
    tourId: "projects",
    sections: [
      {
        title: "Start a project",
        intro: "If you can create projects, you'll see a plus button in the Dashboard header.",
        steps: [
          "Open Dashboard and click the plus button.",
          "Give the project a name people will recognise, usually the client and the job.",
          "Open the project from the Projects page.",
          "Add the first few tasks with owners and due dates.",
          "Upload the brief to Files so everyone works from the same copy.",
        ],
      },
      {
        title: "The four views",
        intro: "Each view shows the same work in a different way. Pick the one that answers your question.",
        points: [
          { label: "Checklist", body: "The task list. Use it for day-to-day work." },
          { label: "Calendar", body: "Tasks and meetings on dates, by day, week or month. Use it to spot crowded weeks." },
          { label: "Roadmap", body: "The plan over time. Use it to talk through timing with your team or client." },
          { label: "People", body: "Who is working on what. Pick someone to filter the task list to their work." },
        ],
      },
      {
        title: "Inside a project",
        points: [
          { label: "Pulse", body: "How far along the project is, and whether anything needs attention." },
          { label: "Project settings", body: "Rename the project, change its description, or archive it when the work is done." },
          { label: "Activity", body: "A running record of what happened, newest first. Check here before asking for an update." },
        ],
      },
    ],
    habits: [
      "Make one project per piece of client work, not one per client. Health and progress mean more on a defined job.",
      "Archive finished projects. They stop counting against your plan's active limit, and your lists stay short.",
      "Read Activity before a check-in. You'll start the meeting already knowing what changed.",
    ],
    related: ["tasks", "project-files", "dashboard"],
  },
  {
    slug: "tasks",
    track: "work",
    title: "Tasks",
    summary: "How to write a task someone can act on, and how to keep it moving until it's done.",
    minutes: 7,
    href: "/projects",
    sections: [
      {
        title: "Create a good task",
        steps: [
          "Open a project and go to the Checklist view.",
          "Click Create Task.",
          "Write the title as an action, such as 'Send logo options to client'.",
          "Add the details someone needs to start without asking you.",
          "Assign one or more people, then set a due date.",
        ],
      },
      {
        title: "Move it along",
        intro: "A task has three states. Change the state from its row in the list.",
        points: [
          { label: "To Do", body: "Agreed, but nobody has started." },
          { label: "In Progress", body: "Someone is working on it now." },
          { label: "Done", body: "Finished. It leaves your active lists and counts toward progress." },
        ],
      },
      {
        title: "When work gets stuck",
        steps: [
          "Mark the task as blocked from its row.",
          "Add a note saying what you're waiting for.",
          "Check the Dashboard: the task now appears under Blocked, and the project's health reflects it.",
          "Clear the block as soon as the work can move again.",
        ],
      },
      {
        title: "Keep people in the loop",
        points: [
          { label: "Notes", body: "Open a task and add a note for progress, decisions or links. The history stays with the task." },
          { label: "Send to a chat", body: "Use the forward button to send a task into a conversation. People can open it straight from the message." },
          { label: "Reminders", body: "Assignees get an email the day before a task is due, sent at 09:00 South African time." },
        ],
      },
    ],
    habits: [
      "Start titles with a verb. 'Homepage' is a topic, 'Review homepage copy' is a task.",
      "Keep tasks small enough to finish in a few days. Progress stays accurate and blocks are easier to see.",
      "Give every task an owner and a date. Unassigned work shows up as needing attention.",
      "Put decisions in a note instead of a chat, so the next person finds them on the task.",
    ],
    related: ["projects", "dashboard", "messages"],
  },
  {
    slug: "project-files",
    track: "work",
    title: "Files and activity",
    summary: "Keep one copy of every brief and design, and see what changed without asking.",
    minutes: 3,
    href: "/projects",
    sections: [
      {
        title: "Add a file",
        steps: [
          "Open a project and scroll to Files.",
          "Upload your brief, design or document.",
          "Tell the team where it is by mentioning it in a task note.",
        ],
      },
      {
        title: "Project files or the Vault?",
        points: [
          { label: "Project files", body: "Work for this project: briefs, designs, drafts and client documents." },
          { label: "The Vault", body: "Company records that outlive any project: contracts, tax, HR and policies." },
        ],
      },
      {
        title: "Follow what happened",
        intro: "Activity sits at the bottom of each project and updates by itself. It records what the team did, newest first.",
      },
    ],
    habits: [
      "Name files so they make sense out of context, such as 'Acme-brief-v2.pdf'.",
      "Replace old versions rather than piling up copies, so nobody works from the wrong one.",
    ],
    related: ["projects", "vault"],
  },
  {
    slug: "calendar",
    track: "work",
    title: "Calendar and meetings",
    summary: "Every meeting and task across all your projects, in one calendar you can take anywhere.",
    minutes: 5,
    href: "/calendar",
    tourId: "calendar",
    sections: [
      {
        title: "Book a meeting",
        steps: [
          "Open Calendar and click Schedule.",
          "Give it a title, and write the agenda so people can prepare.",
          "Pick the day, start time and duration.",
          "Under Where, choose how you'll meet.",
          "Add attendees from your team, and guests by email if you're meeting someone outside it.",
          "Save. OrbitOS sends the invites.",
        ],
      },
      {
        title: "Guests from outside",
        intro: "Guests don't need an OrbitOS account. They answer from a link in their email, and you're told how they replied. Your plan sets how many guests each meeting can have.",
      },
      {
        title: "See it in your own calendar",
        steps: [
          "Open Settings and go to Calendar.",
          "Copy your private subscription link.",
          "Add it to Google, Outlook or Apple Calendar as a subscribed calendar.",
        ],
      },
      {
        title: "Good to know",
        points: [
          { label: "What shows here", body: "Meetings you're invited to and tasks assigned to you, from every project." },
          { label: "Public holidays", body: "South African public holidays are marked by name, so you can plan around them." },
          { label: "Your private link", body: "Anyone with the link can read your schedule. If it gets out, make a new one in Settings." },
        ],
      },
    ],
    habits: [
      "Write an agenda every time. It's what makes a meeting worth attending, and it can be shorter than you think.",
      "Check the week view before promising a date. Tasks and meetings together show how full a week really is.",
      "Subscribe from your phone's calendar so meetings appear beside your personal plans.",
    ],
    related: ["calls", "tasks", "settings"],
  },
  {
    slug: "messages",
    track: "talk",
    title: "Messages",
    summary: "Direct messages, group chats and Town Hall, with your tasks one click away.",
    minutes: 4,
    href: "/messages",
    tourId: "messages",
    sections: [
      {
        title: "Start a conversation",
        steps: [
          "Open Messages.",
          "Use People to find anyone on your team, or Chats for conversations you already have.",
          "Type your message and press Enter to send.",
        ],
      },
      {
        title: "Where to post",
        points: [
          { label: "Direct message", body: "One person, for anything that only concerns the two of you." },
          { label: "Group", body: "A small team working on something together." },
          { label: "Town Hall", body: "Everyone in the company. Owners can pin notices to the top." },
        ],
      },
      {
        title: "Handy things",
        points: [
          { label: "Reply, edit or delete", body: "Hover a message to see these. A reply keeps your answer attached to the message it's about." },
          { label: "Emoji, GIFs and pictures", body: "Use the buttons beside the message box." },
          { label: "Delivered and Read", body: "These appear under your last message, so you know whether it has been seen." },
          { label: "Unread", body: "A red dot marks anything new, and you'll hear a chime wherever you are in the app." },
        ],
      },
    ],
    habits: [
      "Reply to the specific message in a busy group, so people can follow which point you mean.",
      "Forward the task into the chat rather than describing it. Everyone lands on the same details.",
      "Save Town Hall for news that really concerns everyone, so people keep reading it.",
    ],
    related: ["calls", "tasks", "settings"],
  },
  {
    slug: "calls",
    track: "talk",
    title: "Voice and video calls",
    summary: "Call anyone on your team, run scheduled meetings, and bring in guests without leaving OrbitOS.",
    minutes: 5,
    href: "/messages",
    sections: [
      {
        title: "Call someone now",
        steps: [
          "Open their conversation in Messages.",
          "Use the voice or video button at the top of the chat.",
          "Allow your microphone and camera if your browser asks.",
          "They hear it ring, on their phone too if notifications are on.",
        ],
      },
      {
        title: "Join a scheduled call",
        intro: "Open the meeting from your calendar and join it. If you're early you wait in the lobby, and you're let in once a host arrives.",
      },
      {
        title: "During a call",
        points: [
          { label: "Starting state", body: "You join with your camera off and your mic on." },
          { label: "Keep working", body: "Minimise the call and drag it anywhere, or pop it out to float over your other apps." },
          { label: "Add people", body: "Bring someone else in without ending the call, up to your plan's limit." },
          { label: "Outside guests", body: "On plans that allow it, guests join from an invite link with no account needed." },
          { label: "Transcribe", body: "Use the Transcribe button to ask the room if it can be written down." },
        ],
      },
    ],
    habits: [
      "Test your mic in a quick call before an important client meeting.",
      "Use a call when a chat has gone back and forth three times. It usually settles things faster.",
      "Transcribe calls where decisions get made, so nobody has to take notes.",
    ],
    related: ["transcripts", "calendar", "messages"],
  },
  {
    slug: "transcripts",
    track: "talk",
    title: "Transcripts",
    summary: "A searchable written record of your calls, made only when the room agrees.",
    minutes: 3,
    href: "/transcripts",
    tourId: "transcripts",
    sections: [
      {
        title: "Record a call",
        steps: [
          "During a call, click Transcribe.",
          "Everyone in the call is asked whether they agree.",
          "It starts if most people say yes, and stops when the call ends. In a two-person call, both must agree.",
        ],
      },
      {
        title: "Find something later",
        steps: [
          "Open Messages and click Transcripts at the bottom of the list.",
          "Search in plain words, such as 'what did we agree about the logo?'",
          "Open a call to read it line by line, or download it.",
        ],
      },
      {
        title: "Good to know",
        points: [
          { label: "Plans", body: "Transcripts come with paid plans, and each plan has a monthly allowance." },
          { label: "Keeping one", body: "A finished transcript can be filed in the Vault if it needs to sit with company records." },
        ],
      },
    ],
    habits: [
      "Say decisions out loud in the call, such as 'we're going with option two'. They become easy to find.",
      "Search before asking 'what did we decide?' The answer is often one query away.",
    ],
    related: ["calls", "vault"],
  },
  {
    slug: "teams",
    track: "company",
    title: "Your team",
    summary: "See who's here, who has room, and how the company fits together.",
    minutes: 4,
    href: "/teams",
    tourId: "teams",
    sections: [
      {
        title: "Two ways to look",
        points: [
          { label: "Roster", body: "Everyone as a card, with their status and workload." },
          { label: "Tree", body: "Who reports to whom, by department. It mirrors the org chart in Admin Tools." },
        ],
      },
      {
        title: "Read a person's card",
        points: [
          { label: "The halo", body: "The colour around a picture shows rank: gold for Owner, violet for Executive, blue for Manager, teal for Team Lead. Members have none." },
          { label: "The dot", body: "Shows whether they're online right now." },
          { label: "The workload", body: "Shows how busy they are, and which project has most of their attention." },
        ],
      },
      {
        title: "Reach someone",
        steps: [
          "Click anyone to open their profile.",
          "See what they're working on and who they report to.",
          "Send them a message from there.",
        ],
      },
    ],
    habits: [
      "Check someone's workload before you hand them something urgent.",
      "Use Tree when you're new, or when you don't know who to ask.",
    ],
    related: ["tickets", "admin", "profile"],
  },
  {
    slug: "tickets",
    track: "company",
    title: "Tickets",
    summary: "Raise a problem or request with the right person, and see what happens to it.",
    minutes: 4,
    href: "/tickets",
    tourId: "tickets",
    sections: [
      {
        title: "Raise a ticket",
        steps: [
          "Open Tickets and click New ticket.",
          "Choose a subject. The department is picked for you.",
          "Explain what happened or what you need in the details.",
          "Follow its progress under Raised by you.",
        ],
      },
      {
        title: "Which type to choose",
        points: [
          { label: "Department request", body: "Anyone can raise one. The subject sends it to Finance, Research & Innovation or Engineering, starting with that department's lead." },
          { label: "Access request", body: "Anyone can ask for a rank, the Vault or a tool. It goes straight to Internal Management." },
          { label: "Onboarding", body: "Owners and Executives, for a new hire. Goes straight to Internal Management." },
          { label: "Internal move", body: "Owners and Executives, for a promotion or transfer. Goes straight to Internal Management." },
          { label: "Offboarding", body: "Owners and Executives, for someone leaving. Goes straight to Internal Management." },
        ],
      },
      {
        title: "When one lands with you",
        intro: "Open it from Waiting on you, then pick what fits.",
        points: [
          { label: "Add note", body: "Ask a question or record what you've done." },
          { label: "Resolve", body: "It's sorted, so close it." },
          { label: "Escalate", body: "It needs someone above you. The button names who it goes to next." },
        ],
      },
    ],
    habits: [
      "Say what you expected, what happened and what you need. A complete ticket is resolved sooner.",
      "Escalate early when something is beyond you. That's what the ladder is for.",
      "Withdraw a ticket you no longer need, so it stops taking up someone's attention.",
    ],
    related: ["teams", "admin"],
  },
  {
    slug: "vault",
    track: "company",
    title: "The Vault",
    summary: "Your company's important documents, behind a second lock.",
    minutes: 4,
    href: "/vault",
    tourId: "vault",
    sections: [
      {
        title: "Open it for the first time",
        steps: [
          "Open the Vault.",
          "Set a 6-digit passcode. It's separate from your login.",
          "Enter that passcode whenever you come back. The Vault locks again each time the page reloads.",
        ],
      },
      {
        title: "File a document",
        steps: [
          "Open the Vault and upload your document.",
          "File it under a category: Registration, Finance, Tax, HR, Legal, Insurance, Policies or Other.",
          "Choose who can see it.",
        ],
      },
      {
        title: "Who can see what",
        points: [
          { label: "Internal", body: "Visible to the workspace." },
          { label: "Restricted", body: "Only owners and the person who uploaded it. Nobody else's browser ever receives it." },
        ],
      },
      {
        title: "Forgot your passcode?",
        intro: "Too many wrong tries will stop you for a while. You can reset your passcode from a link sent to your email.",
      },
    ],
    habits: [
      "Default to Restricted for payroll, ID documents and anything personal.",
      "File things the day you receive them. A tidy Vault saves you when an auditor or the bank calls.",
      "Don't reuse your login password or an obvious passcode like a birth year.",
    ],
    related: ["project-files", "transcripts", "settings"],
  },
  {
    slug: "profile",
    track: "you",
    title: "Your profile",
    summary: "How your team sees you, from your picture to who you report to.",
    minutes: 2,
    href: "/profile",
    tourId: "profile",
    sections: [
      {
        title: "Update your profile",
        steps: [
          "Click your picture in the top right.",
          "Click the banner or your picture to upload a new one, then crop and zoom it.",
          "Edit your name, title or bio.",
          "Click save. A yellow dot means you have changes that aren't saved yet.",
        ],
      },
    ],
    habits: [
      "Write your bio around what people should come to you for.",
      "Use a wide image for your banner. It also shows at the top of your direct messages.",
    ],
    related: ["first-day", "settings", "teams"],
  },
  {
    slug: "settings",
    track: "you",
    title: "Settings",
    summary: "Your theme, clock, alerts, calendar link and security. Changes save themselves.",
    minutes: 4,
    href: "/settings",
    tourId: "settings",
    sections: [
      {
        title: "What's in each section",
        points: [
          { label: "General", body: "Your account, presence, 24-hour clock, reduced motion and light or dark appearance." },
          { label: "Notifications", body: "Task reminders, RSVP emails, message sounds, call ringtones and device alerts." },
          { label: "Calendar", body: "Your private subscription link for Google, Outlook or Apple." },
          { label: "AI access", body: "Tokens that let your own AI assistant manage your tasks and calendar." },
          { label: "Security", body: "Your password, your sessions, and signing out everywhere." },
        ],
      },
      {
        title: "Control how you appear",
        intro: "Presence sets what your teammates see. Leave it on automatic and OrbitOS works it out, or pin a status that stays until you switch back.",
      },
      {
        title: "If you lose a device",
        steps: [
          "Sign in from another device.",
          "Open Settings and go to Security.",
          "Use Sign out everywhere, which ends every session at once.",
          "Change your password.",
        ],
      },
    ],
    habits: [
      "Turn off the sounds you don't need, and leave alerts on for what matters. You're more likely to notice them.",
      "Use Reduce motion if animations distract you. The whole app calms down.",
      "Pin your presence when you're in deep work, then switch back to automatic.",
    ],
    related: ["ai-access", "calendar", "profile"],
  },
  {
    slug: "ai-access",
    track: "you",
    title: "AI access",
    summary: "Let your own AI assistant check your tasks, book meetings and report on your week.",
    minutes: 6,
    href: "/settings?tab=ai",
    audience: "Paid plans",
    sections: [
      {
        title: "Create a token",
        steps: [
          "Open Settings and go to AI access.",
          "Name the token after what will use it.",
          "Choose how long it lasts: 30 days, 90 days or a year.",
          "Choose what it can do.",
          "Copy the token straight away. It's shown once and can't be seen again.",
        ],
      },
      {
        title: "Choose the right access",
        points: [
          { label: "Read only", body: "Your assistant can look but can't change anything. Start here." },
          { label: "Read and write", body: "It can also create and update tasks, and manage meetings." },
          { label: "Read, write and outside email", body: "It can also invite people outside the workspace. Only turn this on if you need it." },
        ],
      },
      {
        title: "Connect your assistant",
        steps: [
          "Add the OrbitOS MCP server to your assistant's settings, using your token.",
          "Restart the assistant.",
          "Ask it: 'What tasks are assigned to me in OrbitOS?'",
        ],
      },
      {
        title: "What you can ask for",
        points: [
          { label: "Your week", body: "'What's overdue and what's due this week?'" },
          { label: "Scheduling", body: "'Find an hour when Thandi and I are both free on Thursday.'" },
          { label: "Tasks", body: "'Create a task in the Acme project to send the invoice by Friday.'" },
          { label: "Attention", body: "'What's blocked or unassigned on this project?'" },
        ],
      },
      {
        title: "How it stays safe",
        points: [
          { label: "It can't delete", body: "No token can delete anything." },
          { label: "It acts as you", body: "Your assistant has your access, and no more." },
          { label: "You can stop it", body: "Revoke a token at any time. Owners can see every token and switch AI access off for the workspace." },
        ],
      },
    ],
    habits: [
      "Use one token per assistant, so you can revoke one without touching the others.",
      "Pick the shortest lifetime that works for you, and make a new token when it runs out.",
      "Treat a token like a password. If it's exposed, revoke it and make another.",
      "Booking, moving or cancelling a meeting sends real emails, so read what your assistant plans before saying yes.",
    ],
    related: ["settings", "tasks", "calendar"],
  },
  {
    slug: "admin",
    track: "run",
    title: "Admin Tools",
    summary: "Invite people, set ranks, build the org chart and work the full ticket queue.",
    minutes: 8,
    href: "/admin",
    tourId: "admin",
    audience: "Internal Management",
    sections: [
      {
        title: "What Internal Management is",
        intro: "It's the small group who run the workspace itself. It isn't a rank, so anyone of any rank can be in it, and it shows no halo. Admin Tools has its own 6-digit passcode because it can change anyone's access.",
      },
      {
        title: "Bring someone in",
        steps: [
          "Open Admin Tools and enter your passcode.",
          "Go to Invites, enter their email address and choose what they can open. Start from Sales, Developer, Operations or Everything, then tick or untick pages.",
          "Send the invite. It stays listed until it's accepted, and you can withdraw it.",
          "Once they've joined, give them a rank and place them on the org chart.",
        ],
      },
      {
        title: "Change what someone can open",
        intro: "Under Access, press Change next to a person, tick the pages they need and save. It applies at once. Owners always have every page.",
      },
      {
        title: "Set ranks",
        points: [
          { label: "Owner", body: "Gold halo. Has its own flow, separate from the rank picker." },
          { label: "Executive", body: "Violet halo. Can raise onboarding, move and offboarding tickets." },
          { label: "Manager", body: "Blue halo. Can bring in outside guests and appoint Team Leads." },
          { label: "Team Lead", body: "Teal halo. First stop for issues, and comes with departments." },
          { label: "Member", body: "No halo. You can only give ranks below your own." },
        ],
      },
      {
        title: "Build the org chart",
        steps: [
          "Under Structure, create your departments and pick a colour for each.",
          "Drag people from the Members list onto the canvas.",
          "Wire each person to who they report to. People can report to anyone of a higher rank.",
          "Wire a department to the person who heads it, directly above it.",
          "Check Tree on the Teams page, which shows the same chart to everyone.",
        ],
      },
      {
        title: "Work the ticket queue",
        intro: "Internal Management sees every ticket at every step and can step in on any of them. Access, onboarding, moves and offboarding land here directly, and department requests arrive here last, or first if that department isn't set up.",
      },
    ],
    habits: [
      "Keep Internal Management small. Fewer people with this access means fewer accidents.",
      "Wire the org chart before you need it. Ticket escalation follows it, so a gap sends requests to the wrong place.",
      "Change the passcode whenever someone leaves Internal Management.",
      "Clear onboarding and access tickets first, because someone is usually waiting on them to start work.",
    ],
    related: ["plans", "tickets", "teams"],
  },
  {
    slug: "plans",
    track: "run",
    title: "Plans and limits",
    summary: "What each plan includes, what happens at a limit, and how to upgrade.",
    minutes: 3,
    href: "/pricing",
    audience: "Internal Management",
    sections: [
      {
        title: "What each plan gives you",
        intro: "Prices are per month, excluding VAT. Business is R3,599 for up to 45 people. Enterprise is for 46 or more, with limits set by agreement. Paying yearly gets two months free.",
        points: [
          { label: "Free, R0", body: "2 members, 3 projects, 2 people per call, 100 MB of Vault storage." },
          { label: "Starter, R539", body: "5 members, 10 projects, online invoice payments, payroll for 5, 4 people per call, 2 call guests, 3 meeting guests, 20 transcripts a month, 1 GB of Vault storage." },
          { label: "Growth, R1,439", body: "15 members, 50 projects, payroll for 15 with Stitch payouts, 10 people per call, 5 call guests, 100 transcripts a month, 5 GB of Vault storage, departments and Executives." },
        ],
      },
      {
        title: "When you reach a limit",
        intro: "Nothing is taken away. You keep everything you already have, you just can't add more of that thing, and the message tells you which limit you've hit.",
      },
      {
        title: "Upgrade",
        steps: [
          "Open Admin Tools and find your plan.",
          "Request the plan you want.",
          "We'll move your workspace across and send an invoice.",
        ],
      },
    ],
    habits: [
      "Archive finished projects before upgrading. You may have more room than you think.",
      "Delete old Vault scans you don't need to keep. Storage is the limit that fills up quietly.",
    ],
    related: ["admin", "vault", "transcripts"],
  },
];

export function guideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((guide) => guide.slug === slug);
}

export function guidesInTrack(track: TrackId): Guide[] {
  return GUIDES.filter((guide) => guide.track === track);
}

/** The guide after this one, in reading order. */
export function nextGuide(slug: string): Guide | undefined {
  const index = GUIDES.findIndex((guide) => guide.slug === slug);
  return index === -1 ? undefined : GUIDES[index + 1];
}
