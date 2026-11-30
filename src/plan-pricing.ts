const rateUrl = "https://api.frankfurter.dev/v2/rate/USD/KES";
const rateFormat = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 6 });
const dateFormat = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeZone: "UTC" });

export function bindPlanPricing(form: HTMLFormElement): void {
  const currency = form.querySelector<HTMLSelectElement>('select[name="price_currency"]')!;
  const offer = form.querySelector<HTMLInputElement>('input[name="offer"]')!;
  const currentUsd = form.querySelector<HTMLInputElement>('input[name="current_price"]')!;
  const oldUsd = form.querySelector<HTMLInputElement>('input[name="old_price"]')!;
  const currentKes = form.querySelector<HTMLInputElement>('input[name="current_kes"]')!;
  const oldKes = form.querySelector<HTMLInputElement>('input[name="old_kes"]')!;
  const kesPrices = form.querySelector<HTMLElement>("[data-kes-prices]")!;
  const rateInfo = form.querySelector<HTMLElement>("[data-plan-rate]")!;
  const status = form.querySelector<HTMLElement>("[data-rate-status]")!;
  const retry = form.querySelector<HTMLButtonElement>("[data-retry-rate]")!;
  let rate: number | undefined;
  let loading = false;
  let seedKes = true;

  function convertToUsd(kes: HTMLInputElement, usd: HTMLInputElement, kesPerDollar: number): void {
    const amount = Math.round(kes.valueAsNumber / kesPerDollar);
    const outsideRange = Number.isFinite(amount) && (amount < Number(usd.min) || amount > Number(usd.max));
    kes.setCustomValidity(outsideRange ? "Enter a price that converts to between 1 and 1,000,000 US dollars." : "");
    usd.value = Number.isFinite(amount) && !outsideRange ? String(amount) : "";
  }

  function updateUsd(): void {
    if (rate === undefined) return;
    convertToUsd(currentKes, currentUsd, rate);
    convertToUsd(oldKes, oldUsd, rate);
  }

  function showConversion(kesPerDollar: number): void {
    if (seedKes) {
      currentKes.value = currentUsd.value ? (currentUsd.valueAsNumber * kesPerDollar).toFixed(2) : "";
      oldKes.value = oldUsd.value ? (oldUsd.valueAsNumber * kesPerDollar).toFixed(2) : "";
      seedKes = false;
    }
    updateUsd();
  }

  async function loadRate(): Promise<void> {
    loading = true;
    retry.hidden = true;
    status.dataset.error = "false";
    status.textContent = "Getting the latest exchange rate…";
    currentKes.setCustomValidity("Wait for the exchange rate to load.");
    try {
      const response = await fetch(rateUrl, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error("Exchange rate request failed");
      const result = await response.json();
      const date = new Date(`${result.date}T00:00:00Z`);
      if (result.base !== "USD" || result.quote !== "KES" || typeof result.rate !== "number" ||
        !Number.isFinite(result.rate) || result.rate <= 0 || !Number.isFinite(date.getTime())) {
        throw new Error("Invalid exchange rate");
      }
      rate = result.rate;
      status.textContent = `1 USD = ${rateFormat.format(result.rate)} KES on ${dateFormat.format(date)} (Frankfurter). USD prices are rounded to whole dollars.`;
      if (!currentKes.disabled) showConversion(result.rate);
    } catch {
      const unavailable = "Exchange rate unavailable. Retry or enter prices in USD.";
      status.dataset.error = "true";
      status.textContent = unavailable;
      currentKes.setCustomValidity(unavailable);
      retry.hidden = false;
    } finally {
      loading = false;
    }
  }

  function updateMode(): void {
    const promotional = offer.checked;
    const useKes = currency.value === "KES" && !promotional;
    currency.disabled = promotional;
    currentUsd.disabled = oldUsd.disabled = promotional;
    currentUsd.readOnly = oldUsd.readOnly = useKes;
    currentKes.disabled = oldKes.disabled = !useKes;
    kesPrices.hidden = rateInfo.hidden = !useKes;
    if (!useKes) return;
    if (rate !== undefined) showConversion(rate);
    else if (!loading) void loadRate();
  }

  currency.addEventListener("change", updateMode);
  offer.addEventListener("change", updateMode);
  retry.addEventListener("click", () => void loadRate());
  for (const field of [currentKes, oldKes]) field.addEventListener("input", updateUsd);
  for (const field of [currentUsd, oldUsd]) field.addEventListener("input", () => { seedKes = true; });
  updateMode();
}
