"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  vendorRegistrationSchema,
  type VendorRegistrationInput,
} from "@/lib/validators/vendor";
import { useToast } from "@/components/ui/ToastProvider";
import type { Destination, Vendor } from "@/types/database";

interface VendorRegisterFormProps {
  destinations: Destination[];
  existingVendor?: Vendor | null;
}

export function VendorRegisterForm({
  destinations,
  existingVendor,
}: VendorRegisterFormProps) {
  const router = useRouter();
  const { notify } = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<VendorRegistrationInput>({
    resolver: zodResolver(vendorRegistrationSchema),
    defaultValues: existingVendor
      ? {
          business_name: existingVendor.business_name,
          description: existingVendor.description,
          contact_email: existingVendor.contact_email,
          contact_phone: existingVendor.contact_phone,
          whatsapp_number: existingVendor.whatsapp_number ?? existingVendor.contact_phone,
          pickup_location: existingVendor.pickup_location ?? existingVendor.base_location,
          license_number: existingVendor.license_number ?? "",
          base_location: existingVendor.base_location,
          destination_id: existingVendor.destination_id ?? destinations[0]?.id ?? "",
        }
      : {
          destination_id: destinations[0]?.id ?? "",
        },
  });

  const onSubmit = async (values: VendorRegistrationInput) => {
    const res = await fetch("/api/vendor/register", {
      method: existingVendor ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Could not save operator profile", "error");
      return;
    }

    notify(
      existingVendor
        ? "Operator profile updated."
        : "Operator application submitted!",
      "success"
    );
    router.push("/vendor");
    router.refresh();
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm space-y-5"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Business / Operator Name
          </label>
          <input
            type="text"
            {...register("business_name")}
            placeholder="e.g. Biscayne Bay Charters & Huts"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          {errors.business_name && (
            <p className="mt-1 text-xs text-rose-600">{errors.business_name.message}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Business Contact Email
          </label>
          <input
            type="email"
            {...register("contact_email")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          {errors.contact_email && (
            <p className="mt-1 text-xs text-rose-600">{errors.contact_email.message}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Operations Phone
          </label>
          <input
            type="tel"
            {...register("contact_phone")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          {errors.contact_phone && (
            <p className="mt-1 text-xs text-rose-600">{errors.contact_phone.message}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            WhatsApp Number
          </label>
          <input type="tel" {...register("whatsapp_number")} className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm" />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Primary Coastal Destination
          </label>
          <select
            {...register("destination_id")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          >
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          {errors.destination_id && (
            <p className="mt-1 text-xs text-rose-600">{errors.destination_id.message}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Base Marina / Beach Location
          </label>
          <input
            type="text"
            {...register("base_location")}
            placeholder="e.g. Crandon Park Marina Slip 14"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          {errors.base_location && (
            <p className="mt-1 text-xs text-rose-600">{errors.base_location.message}</p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Commercial Marine License / Permit (optional)
          </label>
          <input
            type="text"
            {...register("license_number")}
            placeholder="USCG / Harbor permit #"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Dock / Pickup Location
          </label>
          <input
            type="text"
            {...register("pickup_location")}
            placeholder="e.g. Crandon Park Marina, Slip 14"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Fleet & Safety Description
          </label>
          <textarea
            rows={4}
            {...register("description")}
            placeholder="Describe your vessels, beach huts, briefings, and local experience..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="h-12 w-full sm:w-auto rounded-2xl bg-[#0A2540] px-6 text-sm font-semibold text-white hover:bg-[#113a63] cursor-pointer"
      >
        {isSubmitting
          ? "Saving..."
          : existingVendor
            ? "Save Operator Profile"
            : "Submit Operator Application"}
      </button>
    </form>
  );
}
