import { getI18n } from "@/i18n";
import { saveWorkerAction } from "@/app/actions/workers";
import { adminOptions } from "@/lib/options";
import { BackLink, PageHeader } from "@/components/PortalShell";
import { KeepValuesForm } from "@/components/KeepValuesForm";
import { WorkerFields, workerFormMessages } from "@/components/WorkerFields";

export default async function NewWorker() {
  const { t } = await getI18n();
  const { subs } = await adminOptions();
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/admin/workers" label={t("common.back")} />
      <PageHeader title={t("admin.addWorker")} sub={t("newWorker.sub")} />
      <KeepValuesForm action={saveWorkerAction} messages={workerFormMessages(t)} submitLabel={t("newWorker.submit")} className="card grid gap-4 p-6 sm:grid-cols-2">
        <WorkerFields t={t} subs={subs} />
      </KeepValuesForm>
    </div>
  );
}
