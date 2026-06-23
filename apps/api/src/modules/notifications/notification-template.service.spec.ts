import { NotificationChannel } from "@prisma/client";
import { NotificationTemplateService } from "./notification-template.service";

describe("NotificationTemplateService", () => {
  it("renders localized in-app copy with variables", () => {
    const service = new NotificationTemplateService();

    expect(
      service.render({
        key: "GROUP_STARTED",
        locale: "en-NG",
        variables: {
          groupName: "Assist NG Pilot"
        }
      })
    ).toEqual({
      title: "Group started",
      body: "Assist NG Pilot is now active."
    });
  });

  it("renders channel-specific SMS copy when available", () => {
    const service = new NotificationTemplateService();

    expect(
      service.render({
        channel: NotificationChannel.SMS,
        key: "CONTRIBUTION_PAID"
      })
    ).toEqual({
      title: "Assist NG contribution",
      body: "Your Assist NG contribution payment has been recorded."
    });
  });

  it("exposes template catalog variable hints", () => {
    const service = new NotificationTemplateService();

    const groupStarted = service.catalog().templates.find((template) => template.key === "GROUP_STARTED");

    expect(groupStarted).toMatchObject({
      key: "GROUP_STARTED",
      sampleVariables: {
        groupName: "Assist NG Demo Group"
      }
    });
    expect(groupStarted?.variables[0]).toMatchObject({
      key: "groupName",
      required: true
    });
  });
});
