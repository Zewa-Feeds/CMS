"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Ban, ShieldCheck, MapPin, Star, Sprout, Mail } from "lucide-react";
import { useData, useAuth } from "@/lib/store";
import { ORDER_STATUS_PILL, PAY_STATUS_PILL, REVIEW_STATE_PILL } from "@/lib/constants";
import { formatPaise, customers as customersApi } from "@/lib/api";
import { initials } from "@/lib/utils";
import { Breadcrumbs, PageHeader } from "@/components/ui/Page";
import { Card, CardHead, CardTitle, CardBody } from "@/components/ui/Card";
import { Button, button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { ConfirmModal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { TableWrap, Table, Th, Td, Tr, CellSub, EmptyState, useSortableTable } from "@/components/ui/Table";
import { RoleGate } from "@/components/shell/RoleGate";
import { SendCustomerEmailModal } from "@/components/customers/SendCustomerEmailModal";
import { PreferredCourier } from "@/components/customers/PreferredCourier";

export default function CustomerProfilePage() {
  const { id } = useParams();
  const permissions = useAuth((s) => s.permissions);
  const getCustomer = useData((s) => s.getCustomer);
  const setCustomerStatus = useData((s) => s.setCustomerStatus);
  const toast = useToast();

  const [cust, setCust] = useState(null);
  const [pageState, setPageState] = useState("loading"); // loading | ready | missing
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  /*
   * Declared with the other hooks, ABOVE the loading/missing early returns.
   * Sitting below them changed the hook count between renders — "Rendered more
   * hooks than during the previous render" — which broke the whole page, not just
   * this button.
   */
  const [resendingVerification, setResendingVerification] = useState(false);

  const fetchCustomer = useCallback(async () => {
    try {
      const data = await getCustomer(id);
      if (data) {
        setCust(data);
        setPageState("ready");
      } else {
        setPageState("missing");
      }
    } catch {
      setPageState("missing");
    }
  }, [id, getCustomer]);

  useEffect(() => {
    void fetchCustomer();
  }, [fetchCustomer]);

  const orderHistory = cust?.orderHistory || [];

  const {
    items: sortedOrders,
    requestSort: requestOrderSort,
    getSortDirection: getOrderSortDirection,
  } = useSortableTable(
    orderHistory,
    { key: "order", direction: "desc" },
    {
      order: (o) => (o.placedAt ? new Date(o.placedAt).getTime() : 0),
      items: (o) => o.itemCount ?? 0,
      total: (o) => o.totalPaise ?? (o.total ? o.total * 100 : 0),
      payment: (o) => o.paymentLabel || o.paymentStatus || "",
      status: (o) => o.statusLabel || o.status || "",
    }
  );

  if (pageState === "loading") {
    return <div className="py-20 text-center text-[13px] text-muted">Loading customer profile…</div>;
  }

  if (pageState === "missing" || !cust) {
    return (
      <div className="py-20 text-center">
        <h1 className="mb-2 text-[17px] font-semibold">Customer not found</h1>
        <p className="mb-4 text-[13px] text-muted">No customer profile matching that ID.</p>
        <Link href="/customers" className={button({ variant: "dark" })}>
          Back to Customers
        </Link>
      </div>
    );
  }

  const banned = cust.status === "BANNED" || cust.status === "Banned";
  const canBan = permissions.includes("customers.ban");
  // Hiding the button is a courtesy; the endpoint enforces loyalty.adjust itself.
  const canGiveCoins = permissions.includes("loyalty.adjust");
  /*
   * Re-issuing a verification link emails the customer, so it rides the ADMIN-only
   * customer permission rather than plain view access.
   */
  const canResendVerification = permissions.includes("customers.ban");
  // Ops + Admin — the people who ship. Matches the endpoint's gate.
  const canSetCourier = permissions.includes("orders.status");

  const toggleBan = async () => {
    const nextStatus = banned ? "ACTIVE" : "BANNED";
    setBusy(true);
    try {
      await setCustomerStatus(cust.id, nextStatus);
      toast.push(`${cust.name} ${banned ? "reactivated" : "banned"}.`);
      setConfirm(false);
      await fetchCustomer();
    } catch (err) {
      toast.push(err.message || "Failed to update customer status.", { bad: true });
    } finally {
      setBusy(false);
    }
  };

  const addresses = cust.addresses || [];
  const reviews = cust.reviews || [];


  async function resendVerification() {
    if (resendingVerification) return;
    setResendingVerification(true);
    try {
      await customersApi.resendVerification(id);
      toast.push("A new verification link has been sent.");
      // Re-read so the row reflects the server, not an optimistic guess.
      await fetchCustomer();
    } catch (err) {
      toast.push(err?.message ?? "Could not send the verification link.", { bad: true });
    } finally {
      setResendingVerification(false);
    }
  }

  return (
    <RoleGate perm="customers.view">
      <Breadcrumbs
        parts={[
          { label: "Dashboard", href: "/" },
          { label: "Customers", href: "/customers" },
          { label: cust.name },
        ]}
      />
      <PageHeader
        title={cust.name}
        sub={cust.email}
        actions={
          <>
            <Button
              variant="default"
              onClick={() => setEmailModalOpen(true)}
              className="flex items-center gap-1.5"
            >
              <Mail size={15} /> Send Email
            </Button>
            {/*
              Giving coins starts here because this is where the operator already
              has the customer in front of them. It navigates to the Give Coins
              workflow with the customer preselected rather than reimplementing
              the credit — there is one audited path for moving coins.
            */}
            {canGiveCoins && (
              <Link
                href={`/loyalty/give?customerId=${encodeURIComponent(id)}`}
                className={button({ variant: "dark" })}
              >
                <Sprout size={15} /> Give seeds
              </Link>
            )}
            {canBan &&
              (banned ? (
                <Button variant="primary" onClick={() => setConfirm(true)}>
                  <ShieldCheck size={15} /> Unban customer
                </Button>
              ) : (
                <Button variant="danger" onClick={() => setConfirm(true)}>
                  <Ban size={15} /> Ban customer
                </Button>
              ))}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.8fr]">
        <div className="space-y-4">
          <Card>
            <CardBody>
              <div className="mb-4 flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-navy text-[15px] font-semibold text-teal">
                  {initials(cust.name)}
                </span>
                <div>
                  <div className="font-semibold">{cust.name}</div>
                  <Pill tone={banned ? "red" : "green"}>
                    {cust.statusLabel || cust.status}
                  </Pill>
                </div>
              </div>
              <dl className="space-y-2.5 text-[13px]">
                {[
                  ["Email", cust.email],
                  ["Phone", cust.phone || "—"],
                  [
                    "Registered",
                    cust.registeredAt
                      ? new Date(cust.registeredAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "—",
                  ],
                  [
                    "Email Verified",
                    cust.emailVerified ? (
                      "Yes"
                    ) : canResendVerification ? (
                      <span className="flex items-center gap-2">
                        No
                        <button
                          type="button"
                          onClick={resendVerification}
                          disabled={resendingVerification}
                          className="text-[12px] underline decoration-dotted disabled:opacity-50"
                        >
                          {resendingVerification ? "Sending…" : "Resend link"}
                        </button>
                      </span>
                    ) : (
                      "No"
                    ),
                  ],
                  ["Total orders", cust.orderCount ?? cust.orders ?? 0],
                  [
                    "Total spent (net of refunds)",
                    formatPaise(cust.spentPaise ?? (cust.spent ? cust.spent * 100 : 0)),
                  ],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between border-b border-line-soft pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <dt className="text-muted">{k}</dt>
                    <dd className="mono font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
              {/* Staff-only: asked on the first order, shown on every order page. */}
              <div className="mt-2.5 border-t border-line-soft pt-2.5 text-[13px]">
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-muted">Preferred courier</span>
                  <div className="min-w-0 flex-1">
                    <PreferredCourier
                      customerId={cust.id}
                      value={cust.preferredCourier}
                      canEdit={canSetCourier}
                      onSaved={(v) => setCust((c) => ({ ...c, preferredCourier: v }))}
                    />
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>

          {/* Addresses */}
          <Card>
            <CardHead>
              <CardTitle>Saved Addresses</CardTitle>
            </CardHead>
            <CardBody>
              {addresses.length === 0 ? (
                <p className="text-[12.5px] text-muted">No saved addresses.</p>
              ) : (
                <div className="space-y-2.5">
                  {addresses.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-md border border-line-soft p-3 text-[12.5px] leading-relaxed"
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span className="flex items-center gap-1.5">
                          <MapPin size={14} className="text-muted-2" />
                          {a.name || cust.name}
                        </span>
                        {a.isDefault && <Pill tone="teal">Default</Pill>}
                      </div>
                      <div className="mt-1 text-muted">
                        {[a.line1, a.line2, a.city, a.state, a.pincode]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                      {a.phone && <div className="mt-0.5 mono text-[11.5px]">{a.phone}</div>}
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Reviews */}
          {reviews.length > 0 && (
            <Card>
              <CardHead>
                <CardTitle>Submitted Reviews</CardTitle>
              </CardHead>
              <CardBody className="space-y-2.5">
                {reviews.map((r) => (
                  <div key={r.id} className="rounded-md border border-line-soft p-3 text-[12.5px]">
                    <div className="flex items-center justify-between font-medium">
                      <span>{r.product}</span>
                      <Pill tone={REVIEW_STATE_PILL[r.state] || "grey"}>{r.state}</Pill>
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-amber-deep">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          size={12}
                          fill={i < r.rating ? "currentColor" : "none"}
                          className={i < r.rating ? "" : "text-muted-2"}
                        />
                      ))}
                    </div>
                    <div className="mt-1.5 text-muted">{r.excerpt}</div>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </div>

        <Card>
          <CardHead>
            <CardTitle>Order History</CardTitle>
          </CardHead>
          {orderHistory.length === 0 ? (
            <EmptyState title="No orders yet">This customer hasn't placed an order.</EmptyState>
          ) : (
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th
                      sortable
                      sortDirection={getOrderSortDirection("order")}
                      onSort={() => requestOrderSort("order", "desc")}
                    >
                      Order
                    </Th>
                    <Th
                      right
                      sortable
                      sortDirection={getOrderSortDirection("items")}
                      onSort={() => requestOrderSort("items", "desc")}
                    >
                      Items
                    </Th>
                    <Th
                      right
                      sortable
                      sortDirection={getOrderSortDirection("total")}
                      onSort={() => requestOrderSort("total", "desc")}
                    >
                      Total
                    </Th>
                    <Th
                      sortable
                      sortDirection={getOrderSortDirection("payment")}
                      onSort={() => requestOrderSort("payment", "asc")}
                    >
                      Payment
                    </Th>
                    <Th
                      sortable
                      sortDirection={getOrderSortDirection("status")}
                      onSort={() => requestOrderSort("status", "asc")}
                    >
                      Status
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {sortedOrders.map((o) => (
                    <Tr key={o.orderNo} clickable>
                      <Td>
                        <Link
                          href={`/orders/${o.orderNo}`}
                          className="font-mono text-[12.5px] font-medium hover:underline"
                        >
                          {o.orderNo}
                        </Link>
                        <CellSub>
                          {o.placedAt
                            ? new Date(o.placedAt).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : ""}
                        </CellSub>
                      </Td>
                      <Td right>
                        <span className="mono">{o.itemCount}</span>
                      </Td>
                      <Td right>
                        <span className="mono font-medium">
                          {formatPaise(o.totalPaise ?? (o.total ? o.total * 100 : 0))}
                        </span>
                      </Td>
                      <Td>
                        <Pill tone={PAY_STATUS_PILL[o.paymentLabel || o.paymentStatus] || "grey"}>
                          {o.paymentLabel || o.paymentStatus}
                        </Pill>
                      </Td>
                      <Td>
                        <Pill tone={ORDER_STATUS_PILL[o.statusLabel || o.status] || "grey"}>
                          {o.statusLabel || o.status}
                        </Pill>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
      </div>

      <ConfirmModal
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={toggleBan}
        danger={!banned}
        title={banned ? "Reactivate this customer?" : "Ban this customer?"}
        confirmLabel={banned ? "Unban" : busy ? "Working…" : "Ban customer"}
        message={
          banned
            ? `${cust.name} will be able to place orders and sign in again.`
            : `${cust.name} will be blocked from placing orders and signing in. Order history is preserved.`
        }
      />

      {emailModalOpen && (
        <SendCustomerEmailModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          initialCustomer={cust}
        />
      )}
    </RoleGate>
  );
}

