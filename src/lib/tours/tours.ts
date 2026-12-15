/* ------------------------------------------------------------------ */
/*  Page Tours                                                         */
/*                                                                     */
/*  One tour per page, written for somebody who has never opened      */
/*  OrbitOS. Each step points at one thing on the page and says what   */
/*  it is for and what to do with it.                                  */
/*                                                                     */
/*  A step's `target` is a CSS selector, usually a `[data-tour=…]`     */
/*  attribute set on the page. A step whose target is not on screen    */
/*  is skipped, so a tour adapts by itself to what this person can see */
/*  (an owner-only button, an empty workspace, a phone layout). A step */
/*  with no target is a card in the middle of the screen.              */
/* ------------------------------------------------------------------ */

export interface TourContext {
  isOwner: boolean;
}

export interface TourStep {
  /** CSS selector for the thing being explained. Omit for a centred card. */
  target?: string;
  title: string;
  body: string;
  /** Leave the step out for some viewers, e.g. owner-only advice. */
  when?: (ctx: TourContext) => boolean;
}

export interface Tour {
  id: string;
  /** Which page this tour belongs to. */
  match: (pathname: string) => boolean;
  steps: TourStep[];
}

/** The header is the same on every page, so its steps are shared. */
const HEADER_STEPS: TourStep[] = [
  {
    target: '[data-tour="nav"]',
    title: "Getting around",
    body: "These icons are the main pages: Dashboard, Projects, Calendar, Team, Messages, Tickets and the Vault. Hover one to see its name. The one with the bolder outline is the page you're on.",
  },
  {
    target: '[data-tour="help"]',
    title: "Help on any page",
    body: "Every page has its own walkthrough like this one. Click this button to see it again, or to open Learn for step-by-step guides.",
  },
  {
    target: '[data-tour="settings"]',
    title: "Settings",
    body: "Theme, clock, notifications, calendar subscriptions and security all live behind the gear.",
  },
  {
    target: '[data-tour="profile"]',
    title: "Your profile",
    body: "Your picture shows your status. Click it to set Available, Busy or Do not disturb, or to open your profile and add a photo, a banner and a short bio.",
  },
];

export const TOURS: Tour[] = [
  {
    id: "dashboard",
    match: (p) => p === "/dashboard",
    steps: [
      {
        title: "Welcome to OrbitOS",
        body: "OrbitOS keeps your studio's projects, people, calendar and conversations in one place. This short walkthrough shows you around. Use the arrow keys or the buttons below, and press Esc to stop at any time.",
      },
      ...HEADER_STEPS,
      {
        target: '[role="banner"] [aria-label="Create project"]',
        title: "Start a project",
        body: "Everything in OrbitOS hangs off a project. Click plus to create one, give it a name, and you can start adding tasks, files and meetings to it.",
        when: (ctx) => ctx.isOwner,
      },
      {
        target: '[data-tour="dashboard-header"]',
        title: "Your day at a glance",
        body: "A greeting, the time, and a one-line summary of how the workspace is doing today.",
      },
      {
        target: '[data-tour="dashboard-empty"]',
        title: "Nothing here yet",
        body: "Your dashboard fills up once the workspace has a project. Create one and come back. The rest of this tour will show up then.",
      },
      {
        target: '[data-tour="coming-up"]',
        title: "Coming up",
        body: "Tasks sorted by when they're due: overdue, today, this week and later. Switch between Everyone and Mine to see only your own work. Click a task to open its project.",
      },
      {
        target: '[data-tour="workspace-numbers"]',
        title: "How the workspace is doing",
        body: "Health shows how much work is on track. Attention counts what is overdue, blocked or unassigned across every project.",
      },
      {
        target: '[data-tour="right-now"]',
        title: "What needs you right now",
        body: "Needs you lists work waiting on you. Team load shows who is busy and who has room. Projects at risk flags anything that is slipping.",
      },
      {
        target: '[data-tour="activity"]',
        title: "Blocked work, today and activity",
        body: "Blocked tasks and today's meetings get a card only when there is something in them. Recent activity shows what your team has been doing.",
      },
      {
        target: '[data-tour="overview"]',
        title: "The numbers",
        body: "Open Overview for weekly progress, wins and personal metrics. It's folded away because it's for a weekly look, not for deciding what to do next.",
      },
      {
        title: "You're set",
        body: "Each page has its own short tour the first time you open it. For step-by-step guides to every feature, click the question mark at the top and choose Learn.",
      },
    ],
  },
  {
    id: "projects",
    match: (p) => p === "/projects",
    steps: [
      {
        target: '[data-tour="projects-header"]',
        title: "Projects",
        body: "Every project in your workspace, with its health and progress. You only see the projects you've been added to, unless you own the workspace.",
      },
      {
        target: '[data-tour="projects-list"]',
        title: "Open a project",
        body: "Click a project to open it. Inside you'll find its checklist, calendar, roadmap, people, files and activity.",
      },
      {
        target: '[data-tour="projects-list"]',
        title: "Creating projects",
        body: "New projects are created from the plus button on the Dashboard.",
        when: (ctx) => ctx.isOwner,
      },
    ],
  },
  {
    id: "project",
    match: (p) => /^\/projects\/[^/]+$/.test(p),
    steps: [
      {
        target: '[data-tour="project-back"]',
        title: "Inside a project",
        body: "This is one project's home. The arrow takes you back to the workspace, and refresh reloads the latest from your team.",
      },
      {
        target: '[data-tour="project-settings"]',
        title: "Project settings",
        body: "Rename the project, change its description, or archive it when the work is done.",
      },
      {
        target: '[data-tour="project-pulse"]',
        title: "Pulse",
        body: "How far along the project is, and whether anything needs attention.",
      },
      {
        target: '[data-tour="project-views"]',
        title: "Four ways to look at the work",
        body: "Checklist is the task list. Calendar puts tasks and meetings on dates. Roadmap shows the plan over time. People shows who is working on what.",
      },
      {
        target: '[data-tour="project-tasks"]',
        title: "Tasks",
        body: "Add a task, assign it to someone, set a due date and move it along as it progresses. Mark a task blocked when it's stuck so the team can see it on the Dashboard.",
      },
      {
        target: '[data-tour="project-files"]',
        title: "Files",
        body: "Upload briefs, designs and documents here so everyone on the project works from the same copy.",
      },
      {
        target: '[data-tour="project-activity"]',
        title: "Activity",
        body: "A running record of everything that happened in this project, newest first.",
      },
    ],
  },
  {
    id: "calendar",
    match: (p) => p === "/calendar",
    steps: [
      {
        target: '[data-tour="calendar-header"]',
        title: "Your calendar",
        body: "Meetings you're invited to and tasks assigned to you, from every project, in one calendar. To see them in Google, Outlook or Apple Calendar, use the subscribe link here.",
      },
      {
        target: '[data-tour="calendar-grid"]',
        title: "Days and meetings",
        body: "Switch between month and week, and use the arrows to move through time. Click a meeting to see who's invited and join the call. Schedule books a new meeting and sends the invites.",
      },
    ],
  },
  {
    id: "teams",
    match: (p) => p === "/teams",
    steps: [
      {
        target: '[data-tour="team-header"]',
        title: "Your team",
        body: "Everyone in your workspace, how many teams there are and who is online now.",
      },
      {
        target: '[aria-label="Team views"]',
        title: "Roster or tree",
        body: "Roster shows everyone as a card with their status and workload. Tree shows who reports to whom, by department.",
      },
      {
        target: '[data-tour="team-remove"]',
        title: "Removing people",
        body: "Turn this on to remove someone's seat. Their work stays in the workspace.",
      },
      {
        target: '[data-tour="team-body"]',
        title: "People",
        body: "Click anyone to open their profile, see what they're working on, or send them a message. New people are invited from Admin Tools.",
      },
    ],
  },
  {
    id: "messages",
    match: (p) => p === "/messages",
    steps: [
      {
        target: '[data-tour="messages"] > :first-child',
        title: "Your conversations",
        body: "Chats lists your direct messages, groups and Town Hall, the channel everyone in the company is in. People lists your whole team, so you can start a chat with anyone. A red dot means unread. Transcripts of past calls are at the bottom.",
      },
      {
        target: '[data-tour="message-thread"]',
        title: "The conversation",
        body: "Messages appear here. Hover a message to reply, edit or delete it. The buttons at the top start a voice or video call.",
      },
      {
        target: '[data-tour="message-thread"] [aria-label="Message"]',
        title: "Write a message",
        body: "Type here and press Enter to send. Use the buttons beside it to add an emoji, a GIF or a picture.",
      },
    ],
  },
  {
    id: "tickets",
    match: (p) => p === "/tickets",
    steps: [
      {
        target: '[data-tour="tickets-header"]',
        title: "Tickets",
        body: "Raise a problem or a request here. The subject you pick sends it to Finance, Research & Innovation or Engineering. Onboarding, moves, offboarding and access requests go straight to Internal Management.",
      },
      {
        target: '[data-tour="ticket-new"]',
        title: "Raise a ticket",
        body: "Click New ticket, choose a subject and explain it in the details. You'll see every update on it here.",
      },
      {
        target: '[data-tour="ticket-groups"]',
        title: "Tickets by status",
        body: "Tickets you raised and tickets waiting on you are kept apart. Click one to read it, comment or act on it. Closed tickets are hidden until you ask for them.",
      },
    ],
  },
  {
    id: "transcripts",
    match: (p) => p === "/transcripts",
    steps: [
      {
        target: '[data-tour="transcripts-header"]',
        title: "Transcripts",
        body: "Written records of your calls. A call is only transcribed when most of the people in it agree, and only those people can read it.",
      },
      {
        target: 'form[role="search"]',
        title: "Search what was said",
        body: "Ask in plain words, like 'what did we agree about the logo?', and OrbitOS finds the calls and lines that match.",
      },
      {
        target: '[data-tour="transcripts-list"]',
        title: "Your calls",
        body: "Click a call to read it line by line or download it. To record a new one, use the transcript button during a call.",
      },
    ],
  },
  {
    id: "vault",
    match: (p) => p === "/vault",
    steps: [
      {
        target: '[data-tour="vault-header"]',
        title: "The Vault",
        body: "The company's important documents: contracts, policies, ID documents. The badge shows what you can see. Owners see everything, including restricted files.",
      },
      {
        target: '[data-tour="vault-body"]',
        title: "Locked with a passcode",
        body: "The Vault has its own 6-digit passcode, separate from your login. Set it the first time, then enter it to open the Vault. Once open, you can browse, upload and download documents.",
      },
    ],
  },
  {
    id: "settings",
    match: (p) => p === "/settings",
    steps: [
      {
        target: '[aria-label="Settings sections"]',
        title: "Settings sections",
        body: "General is your account, presence and theme. Notifications is emails, sounds and alerts. Calendar links OrbitOS to Google, Outlook or Apple. AI access lets your own assistant manage your tasks. Security is your password and sessions.",
      },
      {
        target: '[data-tour="settings-panel"]',
        title: "Changes save themselves",
        body: "Flip a switch or pick an option and it's saved straight away. There's no save button to forget.",
      },
    ],
  },
  {
    id: "profile",
    match: (p) => p === "/profile",
    steps: [
      {
        target: '[data-tour="profile-body"] > :first-child',
        title: "Your profile",
        body: "This is how your team sees you. Click the banner or your picture to upload a new one. You can crop and zoom before it saves.",
      },
      {
        target: '[data-tour="profile-save"]',
        title: "Save your changes",
        body: "After editing your name, title or bio, click save. A yellow dot means you have changes that aren't saved yet.",
      },
    ],
  },
  {
    id: "admin",
    match: (p) => p === "/admin",
    steps: [
      {
        target: '[data-tour="admin-header"]',
        title: "Admin Tools",
        body: "For Internal Management: invite people, set ranks, build departments, and manage the plan and billing.",
      },
      {
        target: '[data-tour="admin-body"]',
        title: "A second passcode",
        body: "Admin Tools has its own 6-digit passcode, because it can change anyone's access. Set it once, then enter it each time you come in.",
      },
    ],
  },
];

export function tourFor(pathname: string): Tour | undefined {
  return TOURS.find((tour) => tour.match(pathname));
}
