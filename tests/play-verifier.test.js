import { createPurchaseVerifier } from '../server/commerce/PlayVerifier.js';
const token = 'synthetic-purchase-token';
const request = { itemId:'toddletoy_plus', purchaseToken:token };
const purchase = { purchaseState:0, consumptionState:0, acknowledgementState:0, productId:'toddletoy_plus' };
const mock = (record=purchase) => {
    const get = jest.fn(async () => record);
    const acknowledge = jest.fn(async () => {});
    const fulfill = jest.fn(async () => {});
    const verify = createPurchaseVerifier({ get, acknowledge, fulfill });
    return { get, acknowledge, fulfill, verify };
};
test('fixed package and product; durable fulfillment precedes acknowledgement', async () => {
    const {verify,get,acknowledge,fulfill}=mock();
    expect(await verify(request)).toEqual({status:'owned'});
    expect(get).toHaveBeenCalledWith({packageName:'com.bitstreambluffs.toddletoy',productId:'toddletoy_plus',token});
    expect(fulfill.mock.invocationCallOrder[0]).toBeLessThan(acknowledge.mock.invocationCallOrder[0]);
});
test('pending, cancelled, consumed or mismatched purchases never fulfill or acknowledge', async () => {
    for(const [change,expected] of [[{purchaseState:2},'pending'],[{purchaseState:1},'not-owned'],[{consumptionState:1},'not-owned'],[{productId:'other'},'not-owned']]){
        const {verify,fulfill,acknowledge}=mock({...purchase,...change});
        expect(await verify(request)).toEqual({status:expected});
        expect(fulfill).not.toHaveBeenCalled();expect(acknowledge).not.toHaveBeenCalled();
    }
});
test('already acknowledged restore is fulfilled idempotently without repeat acknowledgement',async()=>{
    const {verify,fulfill,acknowledge}=mock({...purchase,acknowledgementState:1});
    expect(await verify(request)).toEqual({status:'owned'});
    expect(fulfill).toHaveBeenCalledTimes(1);expect(acknowledge).not.toHaveBeenCalled();
});
test('bad input never reaches publisher',async()=>{
    const {verify,get}=mock();
    for(const r of [null,{}, {...request,itemId:'other'}, {...request,purchaseToken:''}, {...request,purchaseToken:'x'.repeat(4097)}]){
        expect(await verify(r)).toEqual({status:'not-owned'});
    }
    expect(get).not.toHaveBeenCalled();
});
test('publisher, persistence and acknowledgement errors fail closed without claiming revocation', async()=>{
    for(const dep of ['get','fulfill','acknowledge']){
        const x=mock(); x[dep].mockRejectedValueOnce(Error('synthetic outage'));
        expect(await x.verify(request)).toEqual({status:'unknown'});
        if(dep!=='acknowledge') expect(x.acknowledge).not.toHaveBeenCalled();
    }
});
test('malformed state cannot grant access',async()=>{
    const {verify,fulfill}=mock({purchaseState:0});
    expect(await verify(request)).toEqual({status:'unknown'});expect(fulfill).not.toHaveBeenCalled();
});
test('a different returned token is rejected and missing dependencies fail closed',async()=>{
    const x=mock({...purchase,purchaseToken:'other-token'});
    expect(await x.verify(request)).toEqual({status:'not-owned'});
    expect(x.fulfill).not.toHaveBeenCalled();
    expect(await createPurchaseVerifier()(request)).toEqual({status:'unknown'});
});
