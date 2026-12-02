import { Plus, Trash2, UserPlus } from 'lucide-react';
import {
  BRANCH_OPTIONS,
  CONTACT_ROLES,
  MANDATE_AGREEMENTS,
  MANDATE_SOURCES,
  MANDATE_TYPES,
  MAX_CO_LISTING_AGENTS,
  MAX_LISTING_CONTACTS,
  OWNERSHIP_TYPES,
  PROPERTY_SUBTYPES,
  ZONING_OPTIONS,
} from '../lib/propertyFeatures';
import { STATUS_DATE_FIELDS } from '../lib/statusDates';
import {
  SA_PROVINCES,
  type Agent,
  type ListingContactPerson,
  type ListingMandateDetails,
  type ListingPropertyProfile,
  type ListingStatusDates,
  type PropertyStatus,
  type PropertyType,
  type ReportingPeriod,
  type SouthAfricanProvince,
} from '../lib/types';
import { FieldLabel, SectionHeading } from './ListingFormHelpers';

interface ListingPropertyTabProps {
  address: string;
  onAddressChange: (v: string) => void;
  suburb: string;
  onSuburbChange: (v: string) => void;
  province: SouthAfricanProvince;
  onProvinceChange: (v: SouthAfricanProvince) => void;
  erfNumber: string;
  onErfNumberChange: (v: string) => void;
  propertyType: PropertyType;
  onPropertyTypeChange: (v: PropertyType) => void;
  agentId: string;
  onAgentIdChange: (v: string) => void;
  lockedAgentId?: string;
  agents: Agent[];
  periodId: string;
  onPeriodIdChange: (v: string) => void;
  periods: ReportingPeriod[];
  status: PropertyStatus;
  onStatusChange: (v: PropertyStatus) => void;
  statusDates?: ListingStatusDates;
  onStatusDatesChange?: (patch: Partial<ListingStatusDates>) => void;
  profile: ListingPropertyProfile;
  onProfileChange: (patch: Partial<ListingPropertyProfile>) => void;
  mandate: ListingMandateDetails;
  onMandateChange: (patch: Partial<ListingMandateDetails>) => void;
  disabled?: boolean;
}

export function ListingPropertyTab({
  address,
  onAddressChange,
  suburb,
  onSuburbChange,
  province,
  onProvinceChange,
  erfNumber,
  onErfNumberChange,
  propertyType,
  onPropertyTypeChange,
  agentId,
  onAgentIdChange,
  lockedAgentId,
  agents,
  periodId,
  onPeriodIdChange,
  periods,
  status,
  onStatusChange,
  statusDates,
  onStatusDatesChange,
  profile,
  onProfileChange,
  mandate,
  onMandateChange,
  disabled = false,
}: ListingPropertyTabProps) {
  const effectiveAgentId = lockedAgentId || agentId;
  const primaryAgent = agents.find((a) => a.id === effectiveAgentId);
  const contacts = mandate.contacts ?? [];
  const coListingIds = mandate.coListingAgentIds ?? [];

  const handleAddContact = () => {
    if (contacts.length >= MAX_LISTING_CONTACTS) return;
    const next: ListingContactPerson = {
      id: `contact-${Date.now()}-${contacts.length + 1}`,
      fullName: '',
      role: 'Seller',
      email: '',
      mobile: '',
    };
    onMandateChange({ contacts: [...contacts, next] });
  };

  const handleUpdateContact = (id: string, patch: Partial<ListingContactPerson>) => {
    onMandateChange({
      contacts: contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const handleRemoveContact = (id: string) => {
    onMandateChange({ contacts: contacts.filter((c) => c.id !== id) });
  };

  const handleAddCoAgent = (coId: string) => {
    if (!coId || coId === effectiveAgentId || coListingIds.includes(coId)) return;
    if (coListingIds.length >= MAX_CO_LISTING_AGENTS) return;
    onMandateChange({ coListingAgentIds: [...coListingIds, coId] });
  };

  const handleRemoveCoAgent = (coId: string) => {
    onMandateChange({
      coListingAgentIds: coListingIds.filter((id) => id !== coId),
    });
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Property Details & Location */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="pb-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span
              className="w-1 h-4 rounded-full bg-emerald-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Property Details &amp; Location
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Core specifications, erf details, and address shown on the live property listing.
              </p>
            </div>
          </div>
          <a
            href="#mandate-details-section"
            className="text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition-colors"
          >
            Jump to Mandate Details ↓
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3.5">
          {/* Left Column: Property Details */}
          <div className="space-y-3.5">
            <div>
              <FieldLabel htmlFor="prop-mandate-type" required ai>
                Mandate Type
              </FieldLabel>
              <select
                id="prop-mandate-type"
                disabled={disabled}
                value={profile.mandateType ?? 'Sale'}
                onChange={(e) =>
                  onProfileChange({
                    mandateType: e.target.value as ListingPropertyProfile['mandateType'],
                  })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {MANDATE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="prop-branch" required>
                Branch
              </FieldLabel>
              <select
                id="prop-branch"
                disabled={disabled}
                value={profile.branch ?? 'Sebokeng'}
                onChange={(e) => onProfileChange({ branch: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {BRANCH_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel htmlFor="listing-type" required ai>
                  Property Category
                </FieldLabel>
                <select
                  id="listing-type"
                  disabled={disabled}
                  value={propertyType}
                  onChange={(e) => onPropertyTypeChange(e.target.value as PropertyType)}
                  className="w-full h-9 px-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Residential">Residential</option>
                  <option value="Townhouse">Townhouse</option>
                  <option value="Commercial">Commercial</option>
                  <option value="Estate">Estate</option>
                  <option value="Vacant Land">Vacant Land</option>
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="prop-subtype" ai>
                  Property Type
                </FieldLabel>
                <select
                  id="prop-subtype"
                  disabled={disabled}
                  value={profile.propertySubType ?? 'House'}
                  onChange={(e) => onProfileChange({ propertySubType: e.target.value })}
                  className="w-full h-9 px-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {PROPERTY_SUBTYPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="prop-ownership" required>
                Ownership Type
              </FieldLabel>
              <select
                id="prop-ownership"
                disabled={disabled}
                value={profile.ownershipType ?? 'Full & Free Title'}
                onChange={(e) =>
                  onProfileChange({
                    ownershipType: e.target.value as ListingPropertyProfile['ownershipType'],
                  })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {OWNERSHIP_TYPES.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel htmlFor="prop-erf-size" ai>
                  Erf Size
                </FieldLabel>
                <div className="flex">
                  <input
                    id="prop-erf-size"
                    type="number"
                    min={0}
                    step="any"
                    disabled={disabled}
                    value={profile.erfSize ?? ''}
                    onChange={(e) =>
                      onProfileChange({
                        erfSize: e.target.value ? Number(e.target.value) : undefined,
                        erfSizeUnit: profile.erfSizeUnit ?? 'm²',
                      })
                    }
                    placeholder="e.g. 450"
                    className="w-full h-9 px-2.5 text-sm font-mono border border-slate-200 rounded-l-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                  <select
                    aria-label="Erf size unit"
                    disabled={disabled}
                    value={profile.erfSizeUnit ?? 'm²'}
                    onChange={(e) =>
                      onProfileChange({ erfSizeUnit: e.target.value as 'm²' | 'ha' })
                    }
                    className="h-9 px-2 text-xs font-medium border border-l-0 border-slate-200 rounded-r-lg bg-slate-50 text-slate-700"
                  >
                    <option value="m²">m²</option>
                    <option value="ha">ha</option>
                  </select>
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="prop-floor-size" ai>
                  Floor Size
                </FieldLabel>
                <div className="flex">
                  <input
                    id="prop-floor-size"
                    type="number"
                    min={0}
                    step="any"
                    disabled={disabled}
                    value={profile.floorSize ?? ''}
                    onChange={(e) =>
                      onProfileChange({
                        floorSize: e.target.value ? Number(e.target.value) : undefined,
                        floorSizeUnit: 'm²',
                      })
                    }
                    placeholder="e.g. 180"
                    className="w-full h-9 px-2.5 text-sm font-mono border border-slate-200 rounded-l-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                  <span className="h-9 px-2.5 text-xs font-medium border border-l-0 border-slate-200 rounded-r-lg bg-slate-50 text-slate-600 inline-flex items-center">
                    m²
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel htmlFor="prop-zoning">Zoning</FieldLabel>
                <select
                  id="prop-zoning"
                  disabled={disabled}
                  value={profile.zoning ?? ''}
                  onChange={(e) =>
                    onProfileChange({ zoning: e.target.value || undefined })
                  }
                  className="w-full h-9 px-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">(Please Select)</option>
                  {ZONING_OPTIONS.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="prop-development">Development / Estate</FieldLabel>
                <input
                  id="prop-development"
                  type="text"
                  disabled={disabled}
                  value={profile.development ?? ''}
                  onChange={(e) =>
                    onProfileChange({ development: e.target.value || undefined })
                  }
                  placeholder="Optional estate name"
                  className="w-full h-9 px-2.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Location & Erf/Portion */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel htmlFor="listing-erf">Erf / Stand No.</FieldLabel>
                <input
                  id="listing-erf"
                  type="text"
                  disabled={disabled}
                  value={erfNumber}
                  onChange={(e) => onErfNumberChange(e.target.value)}
                  placeholder="e.g. Erf 1402"
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <FieldLabel htmlFor="prop-portion">Portion</FieldLabel>
                <input
                  id="prop-portion"
                  type="text"
                  disabled={disabled}
                  value={profile.portion ?? ''}
                  onChange={(e) =>
                    onProfileChange({ portion: e.target.value || undefined })
                  }
                  placeholder="e.g. Portion 1"
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="listing-address" required>
                Address Line
              </FieldLabel>
              <input
                id="listing-address"
                type="text"
                required
                disabled={disabled}
                value={address}
                onChange={(e) => onAddressChange(e.target.value)}
                placeholder="e.g. 18 Mohoeshoe Street"
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel htmlFor="listing-suburb" required ai>
                  Suburb
                </FieldLabel>
                <input
                  id="listing-suburb"
                  type="text"
                  required
                  disabled={disabled}
                  value={suburb}
                  onChange={(e) => onSuburbChange(e.target.value)}
                  placeholder="e.g. Evaton West"
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <FieldLabel htmlFor="prop-city">City</FieldLabel>
                <input
                  id="prop-city"
                  type="text"
                  disabled={disabled}
                  value={profile.city ?? ''}
                  onChange={(e) =>
                    onProfileChange({ city: e.target.value || undefined })
                  }
                  placeholder="e.g. Evaton / Sebokeng"
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel htmlFor="listing-province" required>
                  Province
                </FieldLabel>
                <select
                  id="listing-province"
                  disabled={disabled}
                  value={province}
                  onChange={(e) =>
                    onProvinceChange(e.target.value as SouthAfricanProvince)
                  }
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {SA_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="prop-country">Country</FieldLabel>
                <input
                  id="prop-country"
                  type="text"
                  disabled={disabled}
                  value={profile.country ?? 'South Africa'}
                  onChange={(e) =>
                    onProfileChange({ country: e.target.value || 'South Africa' })
                  }
                  className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <FieldLabel htmlFor="prop-postal-code">Postal Code</FieldLabel>
                <input
                  id="prop-postal-code"
                  type="text"
                  disabled={disabled}
                  value={profile.postalCode ?? ''}
                  onChange={(e) =>
                    onProfileChange({ postalCode: e.target.value || undefined })
                  }
                  placeholder="e.g. 1980"
                  className="w-full h-9 px-2.5 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <FieldLabel htmlFor="listing-status">Listing Status</FieldLabel>
                <select
                  id="listing-status"
                  disabled={disabled}
                  value={status}
                  onChange={(e) => onStatusChange(e.target.value as PropertyStatus)}
                  className="w-full h-9 px-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Available">Available</option>
                  <option value="Under Offer">Under Offer</option>
                  <option value="Sold (Pending)">Sold (Pending)</option>
                  <option value="Sold">Sold</option>
                  <option value="Withdrawn">Withdrawn</option>
                  <option value="Off-Market">Off-Market</option>
                  <option value="Mandate Withdrawn">Mandate Withdrawn</option>
                  <option value="Mandate Cancelled">Mandate Cancelled</option>
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="listing-period">Period</FieldLabel>
                <select
                  id="listing-period"
                  disabled={disabled}
                  value={periodId}
                  onChange={(e) => onPeriodIdChange(e.target.value)}
                  className="w-full h-9 px-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Mandate Details (Staff Only) */}
      <section
        id="mandate-details-section"
        className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-4 scroll-mt-4 shadow-2xs"
      >
        <SectionHeading
          title="Mandate Details"
          subtitle="Mandate signed/expiry dates, source, agreement type, and sole mandate dates. Occupation date may display publicly."
          staffOnly
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3.5">
          {/* Left Column: Mandate Signed Date, Mandate Expiry Date, Occupation Date */}
          <div className="space-y-3.5">
            <div>
              <FieldLabel htmlFor="mandate-signed-date" required>
                Mandate Signed Date
              </FieldLabel>
              <input
                id="mandate-signed-date"
                type="date"
                disabled={disabled}
                value={mandate.mandateSignedDate ?? ''}
                onChange={(e) =>
                  onMandateChange({ mandateSignedDate: e.target.value || undefined })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div>
              <FieldLabel htmlFor="mandate-expiry-date" required>
                Mandate Expiry Date
              </FieldLabel>
              <input
                id="mandate-expiry-date"
                type="date"
                disabled={disabled}
                value={mandate.mandateExpiryDate ?? ''}
                onChange={(e) =>
                  onMandateChange({ mandateExpiryDate: e.target.value || undefined })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="prop-occupation-date"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1"
              >
                <span>Occupation Date</span>
                <span
                  title="May display on the public property website"
                  className="text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded"
                >
                  Public
                </span>
              </label>
              <input
                id="prop-occupation-date"
                type="date"
                disabled={disabled}
                value={profile.occupationDate ?? ''}
                onChange={(e) =>
                  onProfileChange({ occupationDate: e.target.value || undefined })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>

          {/* Right Column: Source, Mandate Agreement, Sole Mandate Start Date, Sole Mandate End Date */}
          <div className="space-y-3.5">
            <div>
              <FieldLabel htmlFor="mandate-source">Source</FieldLabel>
              <select
                id="mandate-source"
                disabled={disabled}
                value={mandate.source ?? ''}
                onChange={(e) =>
                  onMandateChange({ source: e.target.value || undefined })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">(Please Select)</option>
                {MANDATE_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="mandate-agreement" required>
                Mandate Agreement
              </FieldLabel>
              <select
                id="mandate-agreement"
                disabled={disabled}
                value={mandate.mandateAgreement ?? ''}
                onChange={(e) =>
                  onMandateChange({
                    mandateAgreement:
                      (e.target.value as ListingMandateDetails['mandateAgreement']) || undefined,
                  })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">(Please Select)</option>
                {MANDATE_AGREEMENTS.map((ag) => (
                  <option key={ag} value={ag}>
                    {ag}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="sole-start">Sole Mandate Start Date</FieldLabel>
              <input
                id="sole-start"
                type="date"
                disabled={disabled}
                value={mandate.soleMandateStartDate ?? ''}
                onChange={(e) =>
                  onMandateChange({ soleMandateStartDate: e.target.value || undefined })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <div>
              <FieldLabel htmlFor="sole-end">Sole Mandate End Date</FieldLabel>
              <input
                id="sole-end"
                type="date"
                disabled={disabled}
                value={mandate.soleMandateEndDate ?? ''}
                onChange={(e) =>
                  onMandateChange({ soleMandateEndDate: e.target.value || undefined })
                }
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>

        {/* Status Dates: Sold, Withdrawn, Off-Market, Mandate Withdrawn & Mandate Cancelled */}
        {onStatusDatesChange && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900">
                  Status Dates (Sold, Withdrawn, Off-Market &amp; Mandate Outcomes)
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Record the exact date when a property is sold, withdrawn, taken off-market, or when a mandate is withdrawn or cancelled.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {STATUS_DATE_FIELDS.map((spec) => {
                const isActiveStatus = status === spec.status;
                const value = statusDates?.[spec.key] ?? '';
                return (
                  <div
                    key={spec.key}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      isActiveStatus
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : 'bg-slate-50/60 border-slate-200/80'
                    }`}
                  >
                    <label
                      htmlFor={`status-date-${spec.key}`}
                      className="flex items-center justify-between gap-1.5 text-xs font-medium text-slate-700 mb-1"
                    >
                      <span>{spec.label}</span>
                      {isActiveStatus && (
                        <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded">
                          Current
                        </span>
                      )}
                    </label>
                    <input
                      id={`status-date-${spec.key}`}
                      type="date"
                      disabled={disabled}
                      value={value}
                      onChange={(e) =>
                        onStatusDatesChange({
                          [spec.key]: e.target.value || undefined,
                        })
                      }
                      className="w-full h-9 px-2.5 text-sm font-mono border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Private Contacts (Seller / Landlord / Conveyancer) */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <span
              className="w-1 h-4 rounded-full bg-emerald-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Contacts (Seller / Landlord)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Strictly private — never shown on the public property website.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled || contacts.length >= MAX_LISTING_CONTACTS}
            onClick={handleAddContact}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Contact
          </button>
        </div>

        {contacts.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg px-3.5 py-3">
            No seller or owner contacts recorded yet. Click <span className="font-medium text-slate-700">Add Contact</span> to capture seller name, email, and mobile number.
          </p>
        ) : (
          <div className="space-y-2.5">
            {contacts.map((contact, idx) => (
              <div
                key={contact.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg items-end"
              >
                <div className="sm:col-span-3">
                  <FieldLabel htmlFor={`contact-name-${idx}`}>Full Name</FieldLabel>
                  <input
                    id={`contact-name-${idx}`}
                    type="text"
                    disabled={disabled}
                    value={contact.fullName}
                    onChange={(e) =>
                      handleUpdateContact(contact.id, { fullName: e.target.value })
                    }
                    placeholder="Seller full name"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel htmlFor={`contact-role-${idx}`}>Role</FieldLabel>
                  <select
                    id={`contact-role-${idx}`}
                    disabled={disabled}
                    value={contact.role}
                    onChange={(e) =>
                      handleUpdateContact(contact.id, { role: e.target.value })
                    }
                    className="w-full h-8 px-2 text-xs bg-white border border-slate-200 rounded-md"
                  >
                    {CONTACT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <FieldLabel htmlFor={`contact-email-${idx}`}>Email Address</FieldLabel>
                  <input
                    id={`contact-email-${idx}`}
                    type="email"
                    disabled={disabled}
                    value={contact.email ?? ''}
                    onChange={(e) =>
                      handleUpdateContact(contact.id, { email: e.target.value })
                    }
                    placeholder="seller@email.co.za"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
                  />
                </div>
                <div className="sm:col-span-3">
                  <FieldLabel htmlFor={`contact-mobile-${idx}`}>Mobile Number</FieldLabel>
                  <input
                    id={`contact-mobile-${idx}`}
                    type="tel"
                    disabled={disabled}
                    value={contact.mobile ?? ''}
                    onChange={(e) =>
                      handleUpdateContact(contact.id, { mobile: e.target.value })
                    }
                    placeholder="082 000 0000"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRemoveContact(contact.id)}
                    aria-label="Remove contact"
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 4: Listing Agents */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <SectionHeading
          title="Listing Agents"
          subtitle="Primary agent contact details auto-fill from the agency roster."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
          <div>
            <FieldLabel htmlFor="listing-agent" required>
              Primary Listing Agent
            </FieldLabel>
            <select
              id="listing-agent"
              value={effectiveAgentId}
              disabled={disabled || Boolean(lockedAgentId)}
              onChange={(e) => onAgentIdChange(e.target.value)}
              className="w-full h-9 px-2.5 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-600"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>Email Address</FieldLabel>
            <input
              type="text"
              readOnly
              value={primaryAgent?.email || '—'}
              className="w-full h-9 px-2.5 text-xs text-slate-600 bg-slate-100 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <FieldLabel>Mobile Number</FieldLabel>
            <input
              type="text"
              readOnly
              value={primaryAgent?.phone || '—'}
              className="w-full h-9 px-2.5 text-xs font-mono text-slate-600 bg-slate-100 border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {/* Optional Co-Listing Agents */}
        {agents.length > 1 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Add co-listing agent"
                disabled={disabled || coListingIds.length >= MAX_CO_LISTING_AGENTS}
                value=""
                onChange={(e) => handleAddCoAgent(e.target.value)}
                className="h-8 px-2.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
              >
                <option value="">+ Add Co-Listing Agent (Optional)...</option>
                {agents
                  .filter((a) => a.id !== effectiveAgentId && !coListingIds.includes(a.id))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.phone || a.role})
                    </option>
                  ))}
              </select>
              {coListingIds.map((id) => {
                const coAgent = agents.find((a) => a.id === id);
                if (!coAgent) return null;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-md"
                  >
                    <Plus className="w-3 h-3 text-slate-400" />
                    {coAgent.name}
                    {!disabled && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCoAgent(id)}
                        aria-label={`Remove co-listing agent ${coAgent.name}`}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
