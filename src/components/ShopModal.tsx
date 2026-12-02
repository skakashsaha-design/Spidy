import React from 'react';
import { X } from 'lucide-react';
import { GADGETS, SAFE_HOUSES, SHOPS, SUITS, VEHICLES } from '../data/worldData';
import { SaveGameData } from '../types/game';

interface ShopModalProps {
  shopId: string;
  save: SaveGameData;
  onBuySuit: (id: string) => void;
  onBuyGadget: (id: string) => void;
  onBuyVehicle: (id: string) => void;
  onBuyConsumable: (kind: 'medkit' | 'food', cost: number) => void;
  onBuySafeHouse: (id: string) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  shopId,
  save,
  onBuySuit,
  onBuyGadget,
  onBuyVehicle,
  onBuyConsumable,
  onBuySafeHouse,
  onClose,
}) => {
  const shop = SHOPS.find((s) => s.id === shopId) || SHOPS[0];
  // Villain/Hero discount/markup flavor
  const heroDiscount = save.heroRep >= 50 ? 0.9 : 1.0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
      <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-xl bg-[#0b1324] border border-slate-700 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div>
            <h2 className="text-base font-extrabold text-slate-100">{shop.name}</h2>
            <p className="text-xs text-emerald-400 font-bold tabular-nums">
              Balance: ${save.money} {heroDiscount < 1 ? '· Hero 10% Discount Active' : ''}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded bg-slate-800 text-slate-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs text-slate-200">
          {shop.category === 'suit' &&
            SUITS.map((s) => {
              const owned = save.unlockedSuits.includes(s.id);
              const price = Math.round(s.cost * heroDiscount);
              return (
                <ShopRow
                  key={s.id}
                  title={s.name}
                  desc={`${s.tagline} (${s.bonusText})`}
                  owned={owned}
                  price={price}
                  canAfford={save.money >= price}
                  onAction={() => onBuySuit(s.id)}
                />
              );
            })}

          {shop.category === 'gadget' &&
            GADGETS.map((g) => {
              const owned = save.unlockedGadgets.includes(g.id);
              const price = Math.round(g.cost * heroDiscount);
              return (
                <ShopRow
                  key={g.id}
                  title={g.name}
                  desc={g.description}
                  owned={owned}
                  price={price}
                  canAfford={save.money >= price}
                  onAction={() => onBuyGadget(g.id)}
                />
              );
            })}

          {shop.category === 'vehicle' &&
            VEHICLES.map((v) => {
              const owned = save.unlockedVehicles.includes(v.id);
              const price = Math.round(v.cost * heroDiscount);
              return (
                <ShopRow
                  key={v.id}
                  title={v.name}
                  desc={v.description}
                  owned={owned}
                  price={price}
                  canAfford={save.money >= price}
                  onAction={() => onBuyVehicle(v.id)}
                />
              );
            })}

          {(shop.category === 'general' || shop.category === 'food') && (
            <>
              <ShopRow
                title="Nano-Medkit"
                desc="Restores 55 HP instantly during combat."
                owned={false}
                price={60}
                canAfford={save.money >= 60}
                actionLabel="BUY ($60)"
                onAction={() => onBuyConsumable('medkit', 60)}
              />
              <ShopRow
                title="Meridian Street Bento"
                desc="Hearty meal that boosts stamina & restores health."
                owned={false}
                price={35}
                canAfford={save.money >= 35}
                actionLabel="BUY ($35)"
                onAction={() => onBuyConsumable('food', 35)}
              />
            </>
          )}

          {shop.category === 'safehouse' &&
            SAFE_HOUSES.map((sh) => {
              const owned = save.ownedSafeHouses.includes(sh.id);
              const price = Math.round(sh.cost * heroDiscount);
              return (
                <ShopRow
                  key={sh.id}
                  title={sh.name}
                  desc={`District: ${sh.district} — Includes Suit Locker, Upgrades & Save Terminal.`}
                  owned={owned}
                  price={price}
                  canAfford={save.money >= price}
                  onAction={() => onBuySafeHouse(sh.id)}
                />
              );
            })}

          {shop.category === 'upgrade' && (
            <div className="p-4 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
              <div className="font-bold text-sky-300">Kinetic Upgrade Lab</div>
              <p className="text-slate-300">
                Use your Skill Points inside the Pause Menu → Upgrades tab or visit any Safe House terminal to enhance Swing Mastery, Bio-Reel Regen, Armor, and Vehicles.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ShopRow: React.FC<{
  title: string;
  desc: string;
  owned: boolean;
  price: number;
  canAfford: boolean;
  actionLabel?: string;
  onAction: () => void;
}> = ({ title, desc, owned, price, canAfford, actionLabel, onAction }) => (
  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
    <div>
      <div className="font-bold text-sm text-slate-100">{title}</div>
      <div className="text-[11px] text-slate-400">{desc}</div>
    </div>
    <button
      disabled={!owned && !canAfford}
      onClick={onAction}
      className={`px-3 py-1.5 rounded font-bold shrink-0 cursor-pointer ${
        owned
          ? 'bg-emerald-700 text-white'
          : canAfford
            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
      }`}
    >
      {owned ? 'OWNED' : actionLabel || `BUY $${price}`}
    </button>
  </div>
);
