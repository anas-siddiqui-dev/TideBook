"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClientLocationMap } from "@/components/location/ClientLocationMap";
import {
  vendorRegistrationSchema,
  type VendorRegistrationFormInput,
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
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<VendorRegistrationFormInput, unknown, VendorRegistrationInput>({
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
          country_code: existingVendor.country_code ?? "",
          locality: existingVendor.locality ?? "",
          admin_area: existingVendor.admin_area ?? "",
          latitude: existingVendor.latitude ?? null,
          longitude: existingVendor.longitude ?? null,
          service_radius_m: existingVendor.service_radius_m ?? 25000,
          contact_email_public: existingVendor.contact_email_public ?? false,
          contact_phone_public: existingVendor.contact_phone_public ?? false,
          whatsapp_public: existingVendor.whatsapp_public ?? false,
          pickup_location_public: existingVendor.pickup_location_public ?? false,
        }
      : {
          destination_id: destinations[0]?.id ?? "",
          country_code: destinations[0]?.country_code ?? "",
          latitude: null,
          longitude: null,
          service_radius_m: 25000,
          contact_email_public: false,
          contact_phone_public: false,
          whatsapp_public: false,
          pickup_location_public: false,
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

  const selectedDestination = destinations.find((destination) => destination.id === watch("destination_id"));
  const latitude = watch("latitude");
  const longitude = watch("longitude");
  const mapLatitude = latitude ?? selectedDestination?.latitude ?? 0;
  const mapLongitude = longitude ?? selectedDestination?.longitude ?? 0;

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
            onChange={(event) => {
              const destination = destinations.find((item) => item.id === event.target.value);
              setValue("destination_id", event.target.value, { shouldDirty: true });
              if (!watch("country_code") && destination?.country_code) {
                setValue("country_code", destination.country_code, { shouldDirty: true });
              }
            }}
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

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">City / Locality</label>
          <input
            type="text"
            {...register("locality")}
            placeholder="City or coastal locality"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">State / Region</label>
          <input
            type="text"
            {...register("admin_area")}
            placeholder="State, province, or region"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Country ISO Code</label>
          <input
            type="text"
            maxLength={2}
            autoCapitalize="characters"
            {...register("country_code")}
            placeholder="US, IT, AU"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm uppercase"
          />
          {errors.country_code && (
            <p className="mt-1 text-xs text-rose-600">{errors.country_code.message}</p>
          )}
        </div>

        <div className="sm:col-span-2 space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            Business Base / Service Area Center
          </label>
          <ClientLocationMap
            latitude={mapLatitude}
            longitude={mapLongitude}
            label="Select business base location"
            onChange={(nextLatitude, nextLongitude) => {
              setValue("latitude", Number(nextLatitude.toFixed(6)), { shouldDirty: true, shouldValidate: true });
              setValue("longitude", Number(nextLongitude.toFixed(6)), { shouldDirty: true, shouldValidate: true });
            }}
          />
          <p className="text-xs text-slate-500">
            {latitude != null && longitude != null
              ? `Selected: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
              : "Choose the precise base point. Location remains unverified until reviewed."}
          </p>
          <label className="block text-xs font-semibold text-slate-700">
            Declared service radius
            <select
              {...register("service_radius_m", { valueAsNumber: true })}
              className="ml-2 h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs"
            >
              <option value={10000}>10 km</option>
              <option value={25000}>25 km</option>
              <option value={50000}>50 km</option>
              <option value={100000}>100 km</option>
              <option value={250000}>250 km</option>
            </select>
          </label>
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

        <fieldset className="sm:col-span-2 rounded-2xl border border-slate-200 p-4">
          <legend className="px-1 text-xs font-semibold text-slate-800">
            Customer contact visibility
          </legend>
          <p className="mb-3 text-xs text-slate-500">
            Contact details are private by default. Choose which actions customers may see on listings and approved bookings.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["contact_email_public", "Show business email"],
              ["contact_phone_public", "Show phone / call action"],
              ["whatsapp_public", "Show WhatsApp action"],
              ["pickup_location_public", "Show pickup location"],
            ] as const).map(([field, label]) => (
              <label key={field} className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" {...register(field)} className="h-4 w-4 rounded border-slate-300" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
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
