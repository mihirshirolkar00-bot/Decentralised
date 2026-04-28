// Coloured badge for job status

type Status =
  | "Pending"
  | "Active"
  | "Submitted"
  | "Approved"
  | "Disputed"
  | "Resolved"
  | "TimedOut";

const colours: Record<Status, string> = {
  Pending:   "bg-yellow-500/20 text-yellow-400",
  Active:    "bg-blue-500/20 text-blue-400",
  Submitted: "bg-purple-500/20 text-purple-400",
  Approved:  "bg-green-500/20 text-green-400",
  Disputed:  "bg-red-500/20 text-red-400",
  Resolved:  "bg-gray-500/20 text-gray-400",
  TimedOut:  "bg-orange-500/20 text-orange-400",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`badge ${colours[status] ?? "bg-gray-700 text-gray-300"}`}>
      {status}
    </span>
  );
}
