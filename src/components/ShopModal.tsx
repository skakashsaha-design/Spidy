import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  GADGETS,
  SAFE_HOUSES,
  SHOP_ITEMS,
  SHOPS,
  SUITS,
  VEHICLES,
} from '../data/worldData';
import { SaveGameData, VehicleType } from '../types/game';

interface ShopModalProps {
  shopId: string;
  save: SaveGameData;
  onBuySuit: (id: string) => void;
  onBuyGadget: (id: string) => void;
  onBuyVehicle: (type: VehicleType) => void;
  onBuyShopItem: (itemId: string) => void;
  onSellShopItem: (itemId: string) => void;
  onBuySafeHouse: (id: string) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  shopId,
  save,
  onBuySuit,
  onBuyGadget,
  onBuyVehicle,
  onBuyShopItem,
  onSellShopItem,
  onBuySafeHouse,
  onClose,
}) => {
  const [mode, setMode] = useState<'buy' | 'sell'>('buy');
  const shop = SHOPS.find((s) => s.id === shopId) || SHOPS[0];
  const heroDiscount = save.heroRep >= 50 ? 0.9 : 1.0;

  const storeItems = SHOP_ITEMS.filter((item) =>
    item.categories.includes(shop.category),
  );

  const sellableItems = SHOP_ITEMS.map((item) => {
    const qty =
      item.id === 'medkit_pack'
        ? save.medkits
        : item.id === 'snack_pack'
          ? save.foodSnacks
          : save.itemInventory[item.id] || 0;
    return { item, qty };
  }).filter((entry) => entry.qty > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center ui-backdrop p-4">
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-xl bg-[#0b1324] border border-[#475569] text-[#f1f5f9] overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1e293b] bg-[#070b14]">
          <div>
            <h2 className="text-base font-extrabold text-[#f8fafc]">{shop.name}</h2>
            <p className="text-[11px] text-[#94a3b8]">
              {shop.keeperName} · {shop.district}
            </p>
            <p className="text-xs text-[#34d399] font-bold tabular-nums mt-0.5">
              Balance: ${save.money} {heroDiscount < 1 ? '· Hero 10% Discount Active' : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-[#e2e8f0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Buy / Sell Tabs */}
        <div className="flex gap-2 px-4 py-2 border-b border-[#1e293b] bg-[#090f1d]">
          <button
            onClick={() => setMode('buy')}
            className={`px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
              mode === 'buy'
                ? 'bg-[#0284c7] text-white'
                : 'bg-[#1e293b] text-[#cbd5e1] hover:bg-[#334155]'
            }`}
          >
            BUY GOODS
          </button>
          <button
            onClick={() => setMode('sell')}
            className={`px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
              mode === 'sell'
                ? 'bg-[#d97706] text-[#020617]'
                : 'bg-[#1e293b] text-[#cbd5e1] hover:bg-[#334155]'
            }`}
          >
            SELL LOOT & ITEMS ({sellableItems.reduce((acc, s) => acc + s.qty, 0)})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs text-[#e2e8f0]">
          {mode === 'buy' && (
            <>
              <p className="text-[11px] text-[#94a3b8] pb-1">{shop.description}</p>

              {/* Store-specific consumables, meals, tech, and gifts */}
              {storeItems.map((item) => {
                const count =
                  item.id === 'medkit_pack'
                    ? save.medkits
                    : item.id === 'snack_pack'
                      ? save.foodSnacks
                      : save.itemInventory[item.id] || 0;
                const price = item.price;
                return (
                  <ShopRow
                    key={item.id}
                    title={`${item.name}${count > 0 ? ` (Owned: ${count})` : ''}`}
                    desc={item.description}
                    owned={false}
                    price={price}
                    canAfford={save.money >= price}
                    actionLabel={`BUY $${price}`}
                    onAction={() => onBuyShopItem(item.id)}
                  />
                );
              })}

              {/* Clothing Store: Superhero Suits */}
              {shop.category === 'clothing' && (
                <>
                  <div className="font-bold text-[#7dd3fc] uppercase pt-2">Bespoke Superhero Suits</div>
                  {SUITS.map((s) => {
                    const owned = save.unlockedSuits.includes(s.id);
                    const equipped = save.equippedSuitId === s.id;
                    const price = Math.round(s.cost * heroDiscount);
                    return (
                      <ShopRow
                        key={s.id}
                        title={s.name}
                        desc={s.description}
                        owned={equipped}
                        price={price}
                        canAfford={owned || save.money >= price}
                        actionLabel={equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `BUY $${price}`}
                        onAction={() => onBuySuit(s.id)}
                      />
                    );
                  })}
                </>
              )}

              {/* Electronics / Tactical Equipment: Gadgets */}
              {(shop.category === 'electronics' || shop.category === 'equipment') && (
                <>
                  <div className="font-bold text-[#fbbf24] uppercase pt-2">Tactical Gadgets</div>
                  {GADGETS.map((g) => {
                    const owned = save.unlockedGadgets.includes(g.id);
                    const equipped = save.equippedGadgetId === g.id;
                    const price = Math.round(g.cost * heroDiscount);
                    return (
                      <ShopRow
                        key={g.id}
                        title={g.name}
                        desc={g.description}
                        owned={equipped}
                        price={price}
                        canAfford={owned || save.money >= price}
                        actionLabel={equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `BUY $${price}`}
                        onAction={() => onBuyGadget(g.id)}
                      />
                    );
                  })}
                </>
              )}

              {/* Garage: Vehicles */}
              {shop.category === 'garage' && (
                <>
                  <div className="font-bold text-[#fb923c] uppercase pt-2">Fleet Vehicles</div>
                  {VEHICLES.map((v) => {
                    const owned = save.ownedVehicles.includes(v.type);
                    const price = Math.round(v.cost * heroDiscount);
                    return (
                      <ShopRow
                        key={v.type}
                        title={v.name}
                        desc={`${v.description} (Top Speed: ${v.maxSpeed} m/s)`}
                        owned={false}
                        price={price}
                        canAfford={owned || save.money >= price}
                        actionLabel={owned ? 'SUMMON' : `BUY $${price}`}
                        onAction={() => onBuyVehicle(v.type)}
                      />
                    );
                  })}
                </>
              )}

              {/* General / Safehouse Deeds */}
              {(shop.category === 'general' || shop.category === 'safehouse') && (
                <>
                  <div className="font-bold text-[#34d399] uppercase pt-2">Safe House Deeds</div>
                  {SAFE_HOUSES.map((sh) => {
                    const owned = save.ownedSafeHouses.includes(sh.id);
                    const price = Math.round(sh.cost * heroDiscount);
                    return (
                      <ShopRow
                        key={sh.id}
                        title={sh.name}
                        desc={`District: ${sh.district} — Suit Locker, Upgrades & Save Terminal.`}
                        owned={owned}
                        price={price}
                        canAfford={save.money >= price}
                        onAction={() => onBuySafeHouse(sh.id)}
                      />
                    );
                  })}
                </>
              )}

              {shop.category === 'upgrade' && (
                <div className="p-4 rounded-lg bg-[#0f172a] border border-[#1e293b] space-y-2">
                  <div className="font-bold text-[#7dd3fc]">Kinetic Upgrade Lab</div>
                  <p className="text-[#cbd5e1]">
                    Spend Skill Points inside Pause Menu → Upgrades or at any Safe House terminal.
                  </p>
                </div>
              )}
            </>
          )}

          {mode === 'sell' && (
            <>
              {sellableItems.length === 0 ? (
                <div className="p-6 text-center rounded-lg bg-[#0f172a] border border-[#1e293b] text-[#94a3b8]">
                  Your bag has no sellable loot or supplies yet. Defeat Syndicate enemies or buy supplies to trade!
                </div>
              ) : (
                sellableItems.map(({ item, qty }) => (
                  <ShopRow
                    key={item.id}
                    title={`${item.name} (x${qty})`}
                    desc={item.description}
                    owned={false}
                    price={item.sellPrice}
                    canAfford={true}
                    actionLabel={`SELL +$${item.sellPrice}`}
                    onAction={() => onSellShopItem(item.id)}
                  />
                ))
              )}
            </>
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
  <div className="p-3 rounded-lg bg-[#0f172a] border border-[#1e293b] flex items-center justify-between gap-3">
    <div>
      <div className="font-bold text-sm text-[#f1f5f9]">{title}</div>
      <div className="text-[11px] text-[#94a3b8]">{desc}</div>
    </div>
    <button
      disabled={!owned && !canAfford}
      onClick={onAction}
      className={`px-3 py-1.5 rounded font-bold shrink-0 cursor-pointer ${
        owned
          ? 'bg-[#047857] text-white'
          : canAfford
            ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#020617]'
            : 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
      }`}
    >
      {owned ? actionLabel || 'OWNED' : actionLabel || `BUY $${price}`}
    </button>
  </div>
);
