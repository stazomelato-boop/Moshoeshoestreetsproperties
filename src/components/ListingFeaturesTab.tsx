import { Plus, X } from 'lucide-react';
import {
  BACKUP_WATER_OPTIONS,
  EXTERNAL_FEATURE_OPTIONS,
  EXTERNAL_FEATURE_TYPES,
  FURNISHED_OPTIONS,
  GENERAL_FEATURE_OPTIONS,
  GENERAL_FEATURE_TYPES,
  GENERATOR_OPTIONS,
  INTERNET_ACCESS_TAGS,
  MAX_LISTING_FEATURES,
  MAX_LISTING_ROOMS,
  MORE_ROOM_TYPES,
  NEARBY_PUBLIC_TRANSPORT_TAGS,
  PETS_OPTIONS,
  QUICK_ADD_ROOMS,
  ROOM_OPTION_SUGGESTIONS,
  WHEELCHAIR_OPTIONS,
} from '../lib/propertyFeatures';
import type {
  ListingFeatureImpressions,
  ListingFeatureItem,
  ListingPropertyProfile,
  ListingRoomItem,
} from '../lib/types';
import {
  FieldLabel,
  SectionHeading,
  StarRatingInput,
  TagMultiSelect,
} from './ListingFormHelpers';

interface ListingFeaturesTabProps {
  profile: ListingPropertyProfile;
  onProfileChange: (patch: Partial<ListingPropertyProfile>) => void;
  disabled?: boolean;
}

function getRoomSuggestions(roomType: string): string[] {
  for (const key of Object.keys(ROOM_OPTION_SUGGESTIONS)) {
    if (key !== 'default' && roomType.toLowerCase().includes(key.toLowerCase())) {
      return ROOM_OPTION_SUGGESTIONS[key];
    }
  }
  return ROOM_OPTION_SUGGESTIONS.default;
}

export function ListingFeaturesTab({
  profile,
  onProfileChange,
  disabled = false,
}: ListingFeaturesTabProps) {
  const rooms = profile.rooms ?? [];
  const externalFeatures = profile.externalFeatures ?? [];
  const generalFeatures = profile.generalFeatures ?? [];
  const impressions: ListingFeatureImpressions = profile.impressions ?? {};

  const handleAddRoom = (baseType: string) => {
    if (!baseType || rooms.length >= MAX_LISTING_ROOMS) return;
    const sameBaseCount = rooms.filter((r) =>
      r.roomType.toLowerCase().startsWith(baseType.toLowerCase()),
    ).length;
    const label =
      baseType === 'Bedroom' || baseType === 'Bathroom'
        ? `${baseType} ${sameBaseCount + 1}`
        : sameBaseCount > 0
          ? `${baseType} ${sameBaseCount + 1}`
          : baseType;
    const nextRoom: ListingRoomItem = {
      id: `room-${Date.now()}-${rooms.length + 1}`,
      roomType: label,
      count: 1,
      options: [],
    };
    onProfileChange({ rooms: [...rooms, nextRoom] });
  };

  const handleUpdateRoom = (id: string, patch: Partial<ListingRoomItem>) => {
    onProfileChange({
      rooms: rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const handleRemoveRoom = (id: string) => {
    onProfileChange({ rooms: rooms.filter((r) => r.id !== id) });
  };

  const handleAddFeature = (
    kind: 'externalFeatures' | 'generalFeatures',
    featureType: string,
  ) => {
    const list = kind === 'externalFeatures' ? externalFeatures : generalFeatures;
    if (!featureType || list.length >= MAX_LISTING_FEATURES) return;
    const next: ListingFeatureItem = {
      id: `${kind === 'externalFeatures' ? 'ext' : 'gen'}-${Date.now()}-${list.length + 1}`,
      featureType,
      options: [],
    };
    onProfileChange({ [kind]: [...list, next] });
  };

  const handleUpdateFeature = (
    kind: 'externalFeatures' | 'generalFeatures',
    id: string,
    patch: Partial<ListingFeatureItem>,
  ) => {
    const list = kind === 'externalFeatures' ? externalFeatures : generalFeatures;
    onProfileChange({
      [kind]: list.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  };

  const handleRemoveFeature = (
    kind: 'externalFeatures' | 'generalFeatures',
    id: string,
  ) => {
    const list = kind === 'externalFeatures' ? externalFeatures : generalFeatures;
    onProfileChange({ [kind]: list.filter((f) => f.id !== id) });
  };

  const handleImpressionChange = (
    key: keyof ListingFeatureImpressions,
    rating: number,
  ) => {
    const next: ListingFeatureImpressions = { ...impressions };
    if (rating <= 0) {
      delete next[key];
    } else {
      next[key] = rating;
    }
    onProfileChange({
      impressions: Object.keys(next).length > 0 ? next : undefined,
    });
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Living, Connectivity & Eco / Off-Grid Backup */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-4 shadow-2xs">
        <SectionHeading
          title="Utilities, Connectivity & Sustainability"
          subtitle="Furnishing, pet policy, internet access, and solar/water backup systems."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="feat-furnished" ai>
              Furnished
            </FieldLabel>
            <select
              id="feat-furnished"
              disabled={disabled}
              value={profile.furnished ?? ''}
              onChange={(e) =>
                onProfileChange({
                  furnished:
                    (e.target.value as ListingPropertyProfile['furnished']) || undefined,
                })
              }
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">(Please Select)</option>
              {FURNISHED_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="feat-pets" ai>
              Pets Allowed
            </FieldLabel>
            <select
              id="feat-pets"
              disabled={disabled}
              value={profile.petsAllowed ?? ''}
              onChange={(e) =>
                onProfileChange({
                  petsAllowed:
                    (e.target.value as ListingPropertyProfile['petsAllowed']) || undefined,
                })
              }
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">(Please Select)</option>
              {PETS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <FieldLabel htmlFor="feat-internet" ai>
              Internet Access
            </FieldLabel>
            <TagMultiSelect
              id="feat-internet"
              values={profile.internetAccess ?? []}
              suggestions={INTERNET_ACCESS_TAGS}
              placeholder="Type to select tags (e.g. Fibre, LTE / 5G)"
              disabled={disabled}
              onChange={(next) =>
                onProfileChange({ internetAccess: next.length > 0 ? next : undefined })
              }
            />
          </div>
        </div>

        {/* 6 Eco & Backup Checkboxes */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
          {(
            [
              { key: 'borehole', label: 'Borehole' },
              { key: 'solarGeyser', label: 'Solar Geyser' },
              { key: 'backupBatteryInverter', label: 'Backup Battery/Inverter' },
              { key: 'solarPanels', label: 'Solar Panels' },
              { key: 'gasGeyser', label: 'Gas Geyser' },
              { key: 'waterTanks', label: 'Water Tanks' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                profile[item.key]
                  ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(profile[item.key])}
                onChange={(e) =>
                  onProfileChange({ [item.key]: e.target.checked || undefined })
                }
                className="w-4 h-4 rounded border-slate-300 text-emerald-700"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Section 2: Rooms Builder */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <SectionHeading
          title="Rooms"
          subtitle="Use Quick Add or pick more rooms to specify finishes, options, and room counts."
        />

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Quick Add:</span>
          {QUICK_ADD_ROOMS.map((roomName) => (
            <button
              key={roomName}
              type="button"
              disabled={disabled || rooms.length >= MAX_LISTING_ROOMS}
              onClick={() => handleAddRoom(roomName)}
              className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 transition-colors disabled:opacity-50"
            >
              <Plus className="w-3 h-3 text-emerald-600" />
              {roomName}
            </button>
          ))}
        </div>

        {rooms.length > 0 && (
          <div className="space-y-2.5">
            {rooms.map((room, idx) => (
              <div
                key={room.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg items-start"
              >
                <div className="md:col-span-3">
                  <FieldLabel htmlFor={`room-type-${idx}`} ai>
                    Room Type
                  </FieldLabel>
                  <input
                    id={`room-type-${idx}`}
                    type="text"
                    disabled={disabled}
                    value={room.roomType}
                    onChange={(e) =>
                      handleUpdateRoom(room.id, { roomType: e.target.value })
                    }
                    className="w-full h-9 px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="md:col-span-4">
                  <FieldLabel ai>Options</FieldLabel>
                  <TagMultiSelect
                    values={room.options}
                    suggestions={getRoomSuggestions(room.roomType)}
                    placeholder="Type to select tags"
                    disabled={disabled}
                    onChange={(next) => handleUpdateRoom(room.id, { options: next })}
                  />
                </div>
                <div className="md:col-span-3">
                  <FieldLabel htmlFor={`room-desc-${idx}`} ai>
                    Description
                  </FieldLabel>
                  <input
                    id={`room-desc-${idx}`}
                    type="text"
                    disabled={disabled}
                    value={room.description ?? ''}
                    onChange={(e) =>
                      handleUpdateRoom(room.id, {
                        description: e.target.value || undefined,
                      })
                    }
                    placeholder="Optional notes"
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2 flex items-end gap-1.5">
                  <div className="flex-1">
                    <FieldLabel htmlFor={`room-count-${idx}`}>Qty</FieldLabel>
                    <select
                      id={`room-count-${idx}`}
                      disabled={disabled}
                      value={room.count}
                      onChange={(e) =>
                        handleUpdateRoom(room.id, { count: Number(e.target.value) || 1 })
                      }
                      className="w-full h-9 px-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRemoveRoom(room.id)}
                    aria-label={`Remove ${room.roomType}`}
                    className="h-9 w-8 inline-flex items-center justify-center text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="max-w-xs">
          <select
            aria-label="Add more room types"
            disabled={disabled || rooms.length >= MAX_LISTING_ROOMS}
            value=""
            onChange={(e) => handleAddRoom(e.target.value)}
            className="w-full h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="">Add another room type...</option>
            {MORE_ROOM_TYPES.map((rt) => (
              <option key={rt} value={rt}>
                + {rt}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Section 3: External Features */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <SectionHeading title="External Features" />

        {externalFeatures.length > 0 && (
          <div className="space-y-2.5">
            {externalFeatures.map((feat, idx) => (
              <div
                key={feat.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg items-start"
              >
                <div className="md:col-span-3">
                  <FieldLabel htmlFor={`ext-type-${idx}`} ai>
                    External Feature Type
                  </FieldLabel>
                  <select
                    id={`ext-type-${idx}`}
                    disabled={disabled}
                    value={feat.featureType}
                    onChange={(e) =>
                      handleUpdateFeature('externalFeatures', feat.id, {
                        featureType: e.target.value,
                      })
                    }
                    className="w-full h-9 px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
                  >
                    {EXTERNAL_FEATURE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-5">
                  <FieldLabel ai>Options</FieldLabel>
                  <TagMultiSelect
                    values={feat.options}
                    suggestions={EXTERNAL_FEATURE_OPTIONS[feat.featureType] ?? []}
                    placeholder="Type to select tags"
                    disabled={disabled}
                    onChange={(next) =>
                      handleUpdateFeature('externalFeatures', feat.id, { options: next })
                    }
                  />
                </div>
                <div className="md:col-span-4 flex items-end gap-1.5">
                  <div className="flex-1">
                    <FieldLabel htmlFor={`ext-desc-${idx}`} ai>
                      Description
                    </FieldLabel>
                    <input
                      id={`ext-desc-${idx}`}
                      type="text"
                      disabled={disabled}
                      value={feat.description ?? ''}
                      onChange={(e) =>
                        handleUpdateFeature('externalFeatures', feat.id, {
                          description: e.target.value || undefined,
                        })
                      }
                      placeholder="Optional notes"
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRemoveFeature('externalFeatures', feat.id)}
                    aria-label={`Remove ${feat.featureType}`}
                    className="h-9 w-8 inline-flex items-center justify-center text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="max-w-xs">
          <select
            aria-label="Add external feature"
            disabled={disabled || externalFeatures.length >= MAX_LISTING_FEATURES}
            value=""
            onChange={(e) => handleAddFeature('externalFeatures', e.target.value)}
            className="w-full h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="">Add an external feature...</option>
            {EXTERNAL_FEATURE_TYPES.map((t) => (
              <option key={t} value={t}>
                + {t}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Section 4: General Features */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <SectionHeading title="General Features" />

        {generalFeatures.length > 0 && (
          <div className="space-y-2.5">
            {generalFeatures.map((feat, idx) => (
              <div
                key={feat.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg items-start"
              >
                <div className="md:col-span-3">
                  <FieldLabel htmlFor={`gen-type-${idx}`} ai>
                    General Feature Type
                  </FieldLabel>
                  <select
                    id={`gen-type-${idx}`}
                    disabled={disabled}
                    value={feat.featureType}
                    onChange={(e) =>
                      handleUpdateFeature('generalFeatures', feat.id, {
                        featureType: e.target.value,
                      })
                    }
                    className="w-full h-9 px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
                  >
                    {GENERAL_FEATURE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-5">
                  <FieldLabel ai>Options</FieldLabel>
                  <TagMultiSelect
                    values={feat.options}
                    suggestions={GENERAL_FEATURE_OPTIONS[feat.featureType] ?? []}
                    placeholder="Type to select tags"
                    disabled={disabled}
                    onChange={(next) =>
                      handleUpdateFeature('generalFeatures', feat.id, { options: next })
                    }
                  />
                </div>
                <div className="md:col-span-4 flex items-end gap-1.5">
                  <div className="flex-1">
                    <FieldLabel htmlFor={`gen-desc-${idx}`} ai>
                      Description
                    </FieldLabel>
                    <input
                      id={`gen-desc-${idx}`}
                      type="text"
                      disabled={disabled}
                      value={feat.description ?? ''}
                      onChange={(e) =>
                        handleUpdateFeature('generalFeatures', feat.id, {
                          description: e.target.value || undefined,
                        })
                      }
                      placeholder="Optional notes"
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRemoveFeature('generalFeatures', feat.id)}
                    aria-label={`Remove ${feat.featureType}`}
                    className="h-9 w-8 inline-flex items-center justify-center text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="max-w-xs">
          <select
            aria-label="Add general feature"
            disabled={disabled || generalFeatures.length >= MAX_LISTING_FEATURES}
            value=""
            onChange={(e) => handleAddFeature('generalFeatures', e.target.value)}
            className="w-full h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="">Add a general feature...</option>
            {GENERAL_FEATURE_TYPES.map((t) => (
              <option key={t} value={t}>
                + {t}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Section 5: Additional Features */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-4 shadow-2xs">
        <SectionHeading title="Additional Features" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="feat-generator" ai>
              Generator
            </FieldLabel>
            <select
              id="feat-generator"
              disabled={disabled}
              value={profile.generator ?? ''}
              onChange={(e) =>
                onProfileChange({
                  generator:
                    e.target.value && e.target.value !== 'None'
                      ? e.target.value
                      : undefined,
                })
              }
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">(Please Select)</option>
              {GENERATOR_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="feat-transport">Nearby Public Transport</FieldLabel>
            <TagMultiSelect
              id="feat-transport"
              values={profile.nearbyPublicTransport ?? []}
              suggestions={NEARBY_PUBLIC_TRANSPORT_TAGS}
              placeholder="Type to select tags"
              disabled={disabled}
              onChange={(next) =>
                onProfileChange({
                  nearbyPublicTransport: next.length > 0 ? next : undefined,
                })
              }
            />
          </div>

          <div>
            <FieldLabel htmlFor="feat-parking-price">Price per Parking Bay</FieldLabel>
            <div className="flex">
              <span className="h-9 px-3 text-xs font-semibold border border-r-0 border-slate-200 rounded-l-lg bg-slate-50 text-slate-600 inline-flex items-center">
                R
              </span>
              <input
                id="feat-parking-price"
                type="number"
                min={0}
                step="any"
                disabled={disabled}
                value={profile.pricePerParkingBay ?? ''}
                onChange={(e) =>
                  onProfileChange({
                    pricePerParkingBay: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
                placeholder="0"
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-r-lg"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="feat-wheelchair">Wheelchair Accessible</FieldLabel>
            <select
              id="feat-wheelchair"
              disabled={disabled}
              value={profile.wheelchairAccessible ?? ''}
              onChange={(e) =>
                onProfileChange({
                  wheelchairAccessible:
                    (e.target.value as ListingPropertyProfile['wheelchairAccessible']) ||
                    undefined,
                })
              }
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">(Please Select)</option>
              {WHEELCHAIR_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="feat-backup-water">Back-up Water Supply</FieldLabel>
            <select
              id="feat-backup-water"
              disabled={disabled}
              value={profile.backupWaterSupply ?? ''}
              onChange={(e) =>
                onProfileChange({
                  backupWaterSupply:
                    e.target.value && e.target.value !== 'None'
                      ? e.target.value
                      : undefined,
                })
              }
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">(Please Select)</option>
              {BACKUP_WATER_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Section 6: Feature Impressions (5-Star Ratings) */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
        <SectionHeading
          title="Feature Impressions"
          subtitle="Rate property condition & finishes out of 5 stars (click again to clear)."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
          <StarRatingInput
            label="Quality of Kitchens"
            value={impressions.kitchens ?? 0}
            disabled={disabled}
            onChange={(r) => handleImpressionChange('kitchens', r)}
          />
          <StarRatingInput
            label="Quality of Gardens"
            value={impressions.gardens ?? 0}
            disabled={disabled}
            onChange={(r) => handleImpressionChange('gardens', r)}
          />
          <StarRatingInput
            label="Quality of Bathrooms"
            value={impressions.bathrooms ?? 0}
            disabled={disabled}
            onChange={(r) => handleImpressionChange('bathrooms', r)}
          />
          <StarRatingInput
            label="Impression of Improvement"
            value={impressions.improvement ?? 0}
            disabled={disabled}
            onChange={(r) => handleImpressionChange('improvement', r)}
          />
        </div>
      </section>
    </div>
  );
}
