import { Injectable } from "@nestjs/common";
import { NotificationChannel } from "@prisma/client";

export type NotificationTemplateKey =
  | "COMMUNITY_CONCERN_RECORDED"
  | "COMMUNITY_ENDORSEMENT_RECEIVED"
  | "CONTRIBUTION_DEFAULT_RECORDED"
  | "CONTRIBUTION_GRACE_STARTED"
  | "CONTRIBUTION_PAID"
  | "GOVERNANCE_VOTE_COMPLETED"
  | "GOVERNANCE_VOTE_OPENED"
  | "GROUP_STARTED"
  | "MEMBER_EXIT_RESOLVED"
  | "PAYOUT_COMPLETED"
  | "RECOVERY_PAYMENT_RECORDED";

export const notificationTemplateKeys: NotificationTemplateKey[] = [
  "COMMUNITY_CONCERN_RECORDED",
  "COMMUNITY_ENDORSEMENT_RECEIVED",
  "CONTRIBUTION_DEFAULT_RECORDED",
  "CONTRIBUTION_GRACE_STARTED",
  "CONTRIBUTION_PAID",
  "GOVERNANCE_VOTE_COMPLETED",
  "GOVERNANCE_VOTE_OPENED",
  "GROUP_STARTED",
  "MEMBER_EXIT_RESOLVED",
  "PAYOUT_COMPLETED",
  "RECOVERY_PAYMENT_RECORDED"
];

type TemplateVariables = Record<string, string | number | boolean | null | undefined>;

type TemplateCopy = {
  body: string;
  title: string;
};

type ChannelTemplates = Partial<Record<NotificationChannel, TemplateCopy>> & {
  default: TemplateCopy;
};

type LocaleTemplates = Record<NotificationTemplateKey, ChannelTemplates>;

type TemplateCatalogEntry = {
  key: NotificationTemplateKey;
  description: string;
  supportedChannels: NotificationChannel[];
  variables: Array<{
    key: string;
    example: string | number | boolean | null;
    required: boolean;
  }>;
};

const templateCatalog: TemplateCatalogEntry[] = [
  {
    key: "GROUP_STARTED",
    description: "Sent to group members when a contribution group becomes active.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: [{ key: "groupName", example: "Assist NG Demo Group", required: true }]
  },
  {
    key: "COMMUNITY_ENDORSEMENT_RECEIVED",
    description: "Sent when a peer endorsement improves community trust.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "COMMUNITY_CONCERN_RECORDED",
    description: "Sent when a peer concern is recorded for community trust.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "CONTRIBUTION_PAID",
    description: "Sent after a member contribution payment is recorded.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "RECOVERY_PAYMENT_RECORDED",
    description: "Sent when a recovery payment is recorded after a default.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "CONTRIBUTION_GRACE_STARTED",
    description: "Sent when a contribution cycle enters grace period.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "CONTRIBUTION_DEFAULT_RECORDED",
    description: "Sent when a contribution default is recorded after grace period expiry.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "PAYOUT_COMPLETED",
    description: "Sent to a recipient when a group payout is completed.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "GOVERNANCE_VOTE_OPENED",
    description: "Sent to group members when an admin opens a governance vote.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: []
  },
  {
    key: "GOVERNANCE_VOTE_COMPLETED",
    description: "Sent to group members when a governance vote is resolved.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: [{ key: "outcome", example: "approved", required: true }]
  },
  {
    key: "MEMBER_EXIT_RESOLVED",
    description: "Sent to group members when an exceptional member-exit vote is resolved.",
    supportedChannels: [
      NotificationChannel.IN_APP,
      NotificationChannel.EMAIL,
      NotificationChannel.SMS,
      NotificationChannel.PUSH
    ],
    variables: [
      { key: "memberName", example: "Jane Doe", required: true },
      { key: "outcome", example: "member removed", required: true }
    ]
  }
];

const enNgTemplates: LocaleTemplates = {
  GROUP_STARTED: {
    default: {
      title: "Group started",
      body: "{{groupName}} is now active."
    },
    SMS: {
      title: "Assist NG group active",
      body: "{{groupName}} is active on Assist NG."
    }
  },
  COMMUNITY_ENDORSEMENT_RECEIVED: {
    default: {
      title: "Community endorsement received",
      body: "A group peer endorsed your community trust."
    },
    SMS: {
      title: "Assist NG endorsement",
      body: "A group peer endorsed your Assist NG community trust."
    }
  },
  COMMUNITY_CONCERN_RECORDED: {
    default: {
      title: "Community concern recorded",
      body: "A group peer recorded a community trust concern."
    },
    SMS: {
      title: "Assist NG concern",
      body: "A group peer recorded a community trust concern."
    }
  },
  CONTRIBUTION_PAID: {
    default: {
      title: "Contribution paid",
      body: "Your contribution payment has been recorded."
    },
    SMS: {
      title: "Assist NG contribution",
      body: "Your Assist NG contribution payment has been recorded."
    }
  },
  RECOVERY_PAYMENT_RECORDED: {
    default: {
      title: "Recovery payment recorded",
      body: "Your recovery payment has been recorded for this cycle."
    },
    SMS: {
      title: "Assist NG recovery",
      body: "Your recovery payment has been recorded."
    }
  },
  CONTRIBUTION_GRACE_STARTED: {
    default: {
      title: "Contribution grace period",
      body: "This cycle has entered its grace period."
    },
    SMS: {
      title: "Assist NG grace period",
      body: "Your contribution cycle is now in grace period."
    }
  },
  CONTRIBUTION_DEFAULT_RECORDED: {
    default: {
      title: "Contribution default recorded",
      body: "A default was recorded after this cycle grace period expired."
    },
    SMS: {
      title: "Assist NG default recorded",
      body: "A contribution default was recorded after grace period expiry."
    }
  },
  PAYOUT_COMPLETED: {
    default: {
      title: "Payout completed",
      body: "Your group payout has been completed."
    },
    SMS: {
      title: "Assist NG payout",
      body: "Your group payout has been completed."
    }
  },
  GOVERNANCE_VOTE_OPENED: {
    default: {
      title: "Group vote opened",
      body: "A governance vote on payout order is now open in your group."
    },
    SMS: {
      title: "Assist NG vote opened",
      body: "A governance vote is open in your Assist NG group."
    }
  },
  GOVERNANCE_VOTE_COMPLETED: {
    default: {
      title: "Group vote completed",
      body: "The governance vote in your group was {{outcome}}."
    },
    SMS: {
      title: "Assist NG vote completed",
      body: "Your Assist NG group governance vote was {{outcome}}."
    }
  },
  MEMBER_EXIT_RESOLVED: {
    default: {
      title: "Exceptional exit resolved",
      body: "The exceptional exit vote for {{memberName}} resolved: {{outcome}}."
    },
    SMS: {
      title: "Assist NG exit vote resolved",
      body: "Exceptional exit vote for {{memberName}} resolved: {{outcome}}."
    }
  }
};

const templatesByLocale: Record<string, LocaleTemplates> = {
  "en-NG": enNgTemplates,
  en: enNgTemplates
};

@Injectable()
export class NotificationTemplateService {
  catalog() {
    return {
      defaultLocale: "en-NG",
      supportedLocales: Object.keys(templatesByLocale),
      templates: templateCatalog.map((template) => ({
        ...template,
        sampleVariables: template.variables.reduce<Record<string, string | number | boolean | null>>(
          (sampleVariables, variable) => ({
            ...sampleVariables,
            [variable.key]: variable.example
          }),
          {}
        )
      }))
    };
  }

  render(input: {
    channel?: NotificationChannel;
    key: NotificationTemplateKey;
    locale?: string;
    variables?: TemplateVariables;
  }) {
    const locale = input.locale ?? "en-NG";
    const templates = templatesByLocale[locale] ?? templatesByLocale["en-NG"];
    const template = templates[input.key];
    const copy = (input.channel ? template[input.channel] : undefined) ?? template.default;

    return {
      title: this.interpolate(copy.title, input.variables ?? {}),
      body: this.interpolate(copy.body, input.variables ?? {})
    };
  }

  private interpolate(value: string, variables: TemplateVariables) {
    return value.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_match, key: string) => {
      const replacement = variables[key];
      return replacement === null || replacement === undefined ? "" : String(replacement);
    });
  }
}
