import {createAndroidPublisher} from '../server/commerce/AndroidPublisher.js';
const key={packageName:'com.bitstreambluffs.toddletoy',productId:'toddletoy_plus',token:'fake/opaque?token'};
test('fixed host and encoded token, authenticated GET and POST, no redirects',async()=>{
    const fetchImpl=jest.fn(async()=>({ok:true,json:async()=>({purchaseState:0})}));
    const publisher=createAndroidPublisher({accessToken:async()=>'synthetic-credential',fetchImpl});
    expect(await publisher.get(key)).toEqual({purchaseState:0});
    await publisher.acknowledge(key);
    expect(fetchImpl.mock.calls[0][0]).toBe('https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.bitstreambluffs.toddletoy/purchases/products/toddletoy_plus/tokens/fake%2Fopaque%3Ftoken');
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({method:'GET',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer synthetic-credential'}});
    expect(fetchImpl.mock.calls[1][0]).toMatch(/:acknowledge$/);
    expect(fetchImpl.mock.calls[1][1]).toMatchObject({method:'POST',body:'{}'});
});
test('wrong package or SKU never reaches API; unsuccessful responses fail closed',async()=>{
    const fetchImpl=jest.fn(async()=>({ok:false,status:503}));
    const publisher=createAndroidPublisher({accessToken:async()=>'synthetic-credential',fetchImpl});
    await expect(publisher.get({...key,productId:'other'})).rejects.toThrow('Invalid purchase identity');
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(publisher.get(key)).rejects.toThrow('Publisher request unsuccessful');
});
