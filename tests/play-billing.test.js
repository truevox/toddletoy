import { createPlayBilling, PLUS_SKU, PLAY_METHOD } from '../src/commerce/PlayBilling.js';
const good = { itemId: PLUS_SKU, purchaseToken: 'test-token' };
const make = ({ purchases = [good], verify = jest.fn(async () => ({ status: 'owned' })), show = jest.fn(async () => ({ details: {purchaseToken: good.purchaseToken}, complete: jest.fn() })) } = {}) => {
    const service = { getDetails: jest.fn(async () => [{ itemId: PLUS_SKU, price: {currency: 'USD', value: '4.99'} }]), listPurchases: jest.fn(async () => purchases), consume: jest.fn() };
    const browser = { getDigitalGoodsService: jest.fn(async () => service), PaymentRequest: jest.fn(function () {this.show = show;}) };
    return { service, browser, verify, show, billing: createPlayBilling({ browser, verify }) };
};
test('no supported store or verifier cannot start checkout', async () => {
    expect(await createPlayBilling({ browser: {} }).restore()).toEqual({status:'unavailable'});
    const { browser } = make();
    expect(await createPlayBilling({ browser }).buy()).toEqual({status:'unavailable'});
    expect(browser.PaymentRequest).not.toHaveBeenCalled();
});
test('read-only product price comes from Play and no checkout starts', async () => {
    const { billing, browser, service } = make();
    expect((await billing.details()).price).toEqual({currency:'USD',value:'4.99'});
    expect(browser.getDigitalGoodsService).toHaveBeenCalledWith(PLAY_METHOD);
    expect(service.getDetails).toHaveBeenCalledWith([PLUS_SKU]);
    expect(browser.PaymentRequest).not.toHaveBeenCalled();
});
test('restoration filters other SKUs and verifies matching token; never consumes', async () => {
    const { billing, verify, service } = make({ purchases: [{itemId:'other',purchaseToken:'unrelated'},good] });
    expect(await billing.restore()).toEqual({status:'owned'});
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledWith({itemId:PLUS_SKU,purchaseToken:good.purchaseToken});
    expect(service.consume).not.toHaveBeenCalled();
});
test('no purchase is not-owned; unavailable store and verification failure are not definitive revocations', async () => {
    expect(await make({purchases:[]}).billing.restore()).toEqual({status:'not-owned'});
    expect(await make({verify:jest.fn(async()=>{throw Error('offline');})}).billing.restore()).toEqual({status:'unknown'});
    expect(await make({verify:jest.fn(async()=>({status:'pending'}))}).billing.restore()).toEqual({status:'pending'});
});
test('buy starts payment synchronously after explicit caller action and completes only after verification', async () => {
    const complete=jest.fn();const show=jest.fn(async()=>({details:{purchaseToken:good.purchaseToken},complete}));
    const {billing,browser,verify,service}=make({show});
    await billing.details();
    const p=billing.buy();
    expect(show).toHaveBeenCalledTimes(1);
    expect(browser.PaymentRequest.mock.calls[0][0][0].data.sku).toBe(PLUS_SKU);
    expect(await p).toEqual({status:'owned'});
    expect(verify).toHaveBeenCalledTimes(1);expect(complete).toHaveBeenCalledWith('success');expect(service.consume).not.toHaveBeenCalled();
});
test('cancel and rejected or malformed verification never grant ownership', async () => {
    const cancel=make({show:jest.fn(async()=>{const e=Error('cancel');e.name='AbortError';throw e;})});await cancel.billing.details();expect(await cancel.billing.buy()).toEqual({status:'cancelled'});
    const complete=jest.fn();const x=make({show:jest.fn(async()=>({details:{purchaseToken:good.purchaseToken},complete})),verify:jest.fn(async()=>true)});await x.billing.details();expect(await x.billing.buy()).toEqual({status:'unknown'});expect(complete).toHaveBeenCalledWith('unknown');
});
test('purchase is blocked until details are loaded and duplicate checkout is blocked', async () => {
    let finish;
    const show = jest.fn(() => new Promise(resolve => {finish = resolve;}));
    const { billing } = make({show});
    expect(await billing.buy()).toEqual({status:'unavailable'});
    await billing.details();
    const pending = billing.buy();
    expect(await billing.buy()).toEqual({status:'busy'});
    finish({details:{purchaseToken:good.purchaseToken},complete:jest.fn()});
    expect(await pending).toEqual({status:'owned'});
});
