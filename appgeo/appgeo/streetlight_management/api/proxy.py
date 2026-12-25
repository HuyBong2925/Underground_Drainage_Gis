import frappe
import requests
import json

EXTERNAL_API_BASE = "https://gismap.dthub.cloud"
STREETLIGHT_APP_NAME = "denduong"

# ========================
# 🔐 SERVER B CONFIG
# ========================
SERVER_B_BASE_URL = frappe.conf.get("TILESET_BACKEND_BASE_URL")
SERVER_B_API_KEY = frappe.conf.get("TILESET_API_KEY")       # TODO: move to site_config
SERVER_B_API_SECRET = frappe.conf.get("TILESET_API_SECRET") # TODO: move to site_config


def get_server_b_headers(content_type="application/json"):
    headers = {
        "Authorization": f"token {SERVER_B_API_KEY}:{SERVER_B_API_SECRET}",
        "Accept": "application/json"
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers


# GISMAP_COOKIE = ".AspNetCore.Antiforgery.DjS6maPEsAY=CfDJ8ACGaVZFf85LhB9TbiDOuIbj0QIR97V4a0lY0nc02ofjuSO3ntujDgA8XGcSBLzU8mx9zqqSycKU8lfPFE8uKJZlw_DZM1Nf7s-xJ4Edd7EWW9uO8tLlGCfMu4EzYfYExgnnapz86DpX_gpuLfRQeHw; idsrv.session=47B1C1E730EACB56ED8D3B129BBEE1C7; .AspNetCore.Identity.Application=CfDJ8ACGaVZFf85LhB9TbiDOuIbRXElEXHVmvNjN6VslDMtIB_nDnnxIBdxqvXwo1Lv7HiJTgG41kNKf9TWa2R4OBH7n5jhNbpUTsh_z3gsFgOJevgQ3KkOc80zsvW8i66pdPt8R-oI6WyMjNfQIFngaKoJkJZsIL9TJzVA1K1XWxdGy4DABOKWYjh_qcoXK_v3-7FbiETeRr4GfMunZX2OpPmIeQpeHBGyUxu5oKDMaYQjq7HvOy3aFs2AP0CF4vzfzTXTf2xGN2RukddmQebrasTxsKcz6TyaodCRbvax-zLNogOhhZTwfKoCAhHqIiH5yaK0YZYBkYlbsK7HelnFQwkf5h4-5UZIbZM13xFRBLtdzLvJYxw6NBUzHpAm__XnUFHtHNFkxFbU2rrlzoaorBpt2KRUL6rCJeFffVO-C7G_UDHjMpn--wYOJb3guMRZOpyi4nlmhQD05NORlGzB53j_SF6zziLMjhL_ANMI-3flmTxGF1KCaVArpJrp6_FRYB6HAq_BchcBZ1PAQUFnnCtS1hoP12oBv3fkNrPEYSD4HY9yFwcu15RBWbfbfPIX2sGDIQ-o2dX0KnHwNWWGWOKR1vxs7beEmZkAXpyUC9Xy65sfJ0H8elf7prGw61hDgsYH8LcdS3Yqx5LeWecLs-rn9PBro_LnqkBtABETFiw_8bAB1Ko03A3vNF0YOHs6YQcAa6_Y4sUU0BHPtDVS2CzkRxTh-FyAKKaz20-aPMoSNuc1gG-nnNbZ9GQV1JMrzkCDYahYIBK2AFSivbTP5NkImzzNA3UcPNrE42KAy-nYf2zr-zq1hlqE8RoRpS8UxATkp3qjnJ7iEEjN1FpML0jPufDISLdMe8ePVG3MNWoRgx1o0rKQL1QkLEJ-tZg6xhd7gOrdMA6DXs1O_lEEpEfN9gv3BetmZiXquIpJBJI2DwHJekaDxOvuGwNo6xKUF8pRnbJ-H22NsP9XAs-C9r2QnsHfPpnIOt5ga_QaIVyXOKTqBtz8CT9vCuXGn9SoX8A; Identity.External=chunks-3; Identity.ExternalC1=CfDJ8ACGaVZFf85LhB9TbiDOuIYVYZ4z0Hn2QoEzg-ArezIZiGd_4hputTlVpUI6KOS_-vZBNvznX112t1gxIm44tROFyjKj0hac6S2H8sn-Dkt28HBwg_O8BkL8z9Umwdu9jiOWx1Xu4tj8EceAOdru6JJDulVIZntwcg-Hv3WBtvMo4IhCL1u4kmbdSfPUvpuou5TlueQKz96ZLhQ9fq7N7DbsYFkOoKBKDWhV8S5s4roDrhoqiaTx4jhTK_1S7WRMhD6A3k1kHK_xLWEfUOdFdJWQlEtiDIaMrRrDVAa9YkCACJ8VbNPsOfE5YuvmJFCiCCncBw-NukhbfGxWNJcnuDffEiUXkEOyKNrWuSIk0LZPz_9Cdcp7VWCvJV3EeL9NoBm-1ybiK5pMuhrBY3y9ANYVp2S4GEZ2WB_gsvgUuWrT9Lh2QKZ1XJ70yheTbPV3WSEbBTCfQBoriVuuWEgEmqB2oL-zJNGICezHKRH5BEU34Rkh107tZXYbapRwyIwLLUdmxv_MZWELafS0nL9J1BtNQdlmHx3hU_54bTRrdjlKpT2vGMNBEEQFZzVwFfKb8dBBVeGCO6iSLCn-wGQskde_gPIHVE2v0goRU5SXKfOeW1Xhqhzc20dFYsVgJyXGph5y3KeE1AT40Pn05pIGw_wlyFiFpcUrQybV-uTTfNMQIeenTlj5sS0h-71DRVh5UWr2agEDPhtI9uMaqjGVKVOwnif_boTin7D5bdCRVdq5s93q_z1Jbj4j3C4ES2axVorPiehN4vmjIuZ8Yc6_hm_FvIES8CaygHkg9DhmpdXypTsQdCam_bjzkWb3TrmRyLVEF33cNYRc_6FYPD4gJZfW_jQbFilb4egloXDWKq1TMEQ46F6wamLia59isZRQVyFZP98jC5B565Ge0EDaPR3RcGobA2RQHox7_lfsxUMXS3qDRQwKpVQI9rroEfq_RJbMuYzxsQwcF_4kfPxn8XPxOhvu3SZ64EUVrFD14lggwis1-g8fOVRzuYkpThbPiIP5x3MtJY3EmTOWVix8jSXKF-QNwqz3tC9_nVdNw0xT7YeqLDGf9_IbNc1MoES3Y8ys070l1hGxmyQW53d4SNmA89D2QiMDav44HAqdzxnVwAedAmEXOvZozRlLfjmYgc98n1qin0mJa6_cL5LPyiYPcnb3Y58TDl7dI6ecAmkVnTtodlED9X6JZgpXJpGYKcBRaST0HEh4K5IczQIKxGFrq4aPIiqjUO5HQNfK-T3JN0YI9eVth4oYgXJGhcj5EHMaekNbrt411l9egMBr_wY5P4eeD8GZgjB8IEwu-oM--6pB88SoExDm1OYNH3gbeWAqtbBoPZZyt6l_r9oGkfJLXA7iOQJxC_613s0PxUGJz9TPJWuNNMyrT9cHfcKH9bp5b65yzolxbRnEZEsER-bsp55xsXtWC__BA5YEemVCe6-moKNOKZVesGFSzk_teRW9jwCg0iYqhgvEbT2ErtWjzGYxpplmpX_3TWbDlvBb1jYlzhJ6iSkX9kimTB_sRaVuwrmyESuqJHD5Ecx5BX_QyOhiDeYvOj3YubEPa_NKCjsndSG4NAawUA2yn3y0gP-FkPsOFYidrqSXJW8CkDzbw1K11GoBv_yMl-Ka1_dmpVD8kQ4XWA6oySMxe1mNYKwDO2tPppuC3exTlMIP1_MlIGQw7_tBBQqi9g2VR3g2juJQDDR2c8N9xvJiPN_CLnuC5iNm3Jwmm_Zu--QOYFLqxV9wBlatsSZR7mJxrD5CcdfXDUSKodV0iG1W8ArVxg178n_gow6Ez2jYDQ0kvE2j_itGbkZ_iRoSwFYzw6KFHEGoHxeEvuzLBprozb3vc6kRQRZro95dG2L44cXY7V0ePdu6vEi_sCfQzYYkbXcFQL-RDq20vqc9dMykGmU30xaPfN6_DKVdNqCwMDCWdp88lECKreXJesFHWedNIQeTYZhC_j2hXIbxOylVVCBg6rrYpYA-KBrELRDFay66AIZKdf-mwmksqBxHHcl5w3VbNA7WaSlWVjcpAg1y1jhJRF9vIn8o-YzZHuFcJpm_wASlKrWZrm-PHCwPaS1yJSu72W9iepbBpU-OrpYpsBSRZpNSj9W60-mW3wwtXtArbfOgN7NAXIe_xe3xu2eLnrUkwbzmj4hoPwdEdjk-abnhqxuFc8NnJHvFy-Eg8imUfISBOqPoS925uQqYXMtaMRCwQ0Ak1jncdID5RJ8cSDw25DlxT8VHuf7g82DA-nV-0ArdAuq3FxUeQlAE1Dl9wuM_TIp1pKm31iJcpVZeReaSfT7ur72rCXeNd2WzUhV_c9cyn7bMzxVkIe9QSIH92kuYu0jA8h6Bsrz4lWVMoWXY062kbjtnqV8c6xXS1uBFmJyRruF4079scSGPKXjJsoQ9dORxYRQjZ_GZHt6Gsw89A2SlwqXdOH-xcOyJmWnD82PnthrRzD3TxPyLe1YhGQSgC9Yk9M3Zx6lPq7p-jQAz6x3Wmgi5V8OpL-LlI4DM0eTaiqpl8wzI0_6JZORZt60kumO0uupFgDkAsA7xAgMOiVlVCUESQxxIeZRpZx3VAzLmeNih8mUNxJjGmrhdrogcmsS1ZtJZyGLWgGm9SY_TaS96sqvE2MmhMUfEGYCctvXT1ToWmr6olSRGGg1h3_SNwx9nHlbHcaN696JC_gOnKkT0RWfzqWbwem5NI6B0Dr2rKOkEqZ1hf4Z8AM2Np2ocbShq4Y2fadekt_EOJfBfBlKIziLkFuCuUfgpkRuRQneLiVsOgQmfwXoes1uRKy09D0SSDBewAsJUq3-6VRk2XV8b-Y6xiard0Cq1gdZAHBtPBED9289jQayvEkWxMySHc11u7IWFk04A8Nlr7_vHVy0IQW50M2uhkwDygXmIxZQ1LCfnBW9n5PdThoR8eFXWC13WLYsAiL_E1CZX0CaUUO7c_lJV1nWIMeXzJdL-yTJlerYldirKpGf7m8I7TXBwEsmFlIgKaeYm6LlTOe5JIKwezJ-2VyIGcyfm2B1stKftjZgX1KLDRtRhIXNTjfd-9guu0YFpvsqWY2ZbWodSc3VRigtrDfMUKZmdCEVsjTkA71V-ElQkd-8gHZ8q16M9wgEoPvYwNMyhKXHcEAHMpfQaznaUm-I91plZuJmdef26F_dQODAL0YyanN5iImce4x_Jk_Mi9qbreiKwfqnzcIjJOhC_fKBa4e2xz8XdKZD5ty5bOFtBYg5SVcUQ-BO32HfGKv3t5eUvinhetl5gUvv5utW4w1sEmYgjgtAiUBD5WiyZHyAYlbPGBXTONehQyqRcZvxnIGAY0JmHjleOG0LA-fp5OlNV86_dPT-mJyZGBeUbPP99e8UFAvb4eBLtkzn6urxe7XegXMiKXuvDzgmgnl3BoUKFMNI5QMyc8Jb3Izr4fzXqFyGDItIVFfwaPa2TtRHsZ9eJZGwVe0GVd7rK5O5tog6QyTZii87oT3vMFGOn0wiq93Ne8-bUT1qnXKC5cJ1CivTu7uET-Z4f5kAqjoa4TStZ7-SfXbz0Ea--VKxITqRtMR5tfUq_SxrfBoh0XMtgpI3JTUaDTJAYPq10dd_In3nG6CF47kO6JpKnDF1V789FJBhLFggZK3IoMvLPrQP72De7XeGxrq3gy8SiaYwVlfRA43gssxlrITEkxilWnCd79r8Ox0ApO0oAXi4rD3-FPP_Mp-ISEEbMFk_LuvQVKCwnumpczp4mCX5dtDdlTegzKIFBu-NUjXf9lygHrKLlNI6trY4JO8_83jWoClsizJNtIqViklHy1bXPKuGR14cpVFuNFYtyzv-tnE_J9LsBSBii6Mk9r7IfPNmfaStZk9jw9iyhORdt5GIcdLb80J5zKz5pKa3BDRuyy6IFSwCAzxK00eGLJ_HcBh-oECNv93h5-0YH4hUIYlMesp9KKh29SwGbYJFpvvsA_A6wiv_Y2lc1p7G9GFqZOpSrODWiZiJTdnle; Identity.ExternalC2=gzxy8_C8pWE7M4ZbsuN_v2RC5PQCCwgtouUWv2bfEFaD9vGRiHzCJ8trdBeGKnimXxWmJpbqjCyOpDpDL-IeeX7w0ceXZcQkv9oSnJZuWOqaQRjtiEYAwrpUyPdYFv9f3HE0AnRYTPD0Xwiy4RZfk8SoHyE5GcengX7H2MmR0WjIaRgo07BLoM38F8hlyw9BQFgG6WhG0T5V6RROhQMHzA64eD9EOBxXR3eSAq0eGe2E8Rt05UJZ6LIXKEI1VmR2GQ_hJBZbtqlLbOE4bc0uvpqTp-ALkRTLD7pMMgLu-XkFTWl9sO5tjHhq5ryiHkHTVzYDSsybjzkWpoOaP2qk7EFizajBHY0FkKusElkJvR7riye7RK4RJ5yNnm6RlePlrMGCn_aKoFL3NoCLm4JvIau3S6HCK7uiIzyeG7FrDP7LfayhRe6H8fdp6PIgvihiZ7MUJvGcg1sfMzb_dBX4jD3UyxWib5ch3qcA-Y6dT3_DER6wJr19DaDcc7RtwE5BUci5Uy_Buc51ZjCL4eRpu4epIO0Hai6dWTQH1SWnKic2KAeahC6cuX3WdNrgBNYKd0uS9bDKRvZV5e8iF6r4GMfcbKBi0nSCsmWO8MzX6yCItwIMDzOzGQIKe99JRefuSmST0bd9qFc2r1nvmm5XpNurm7oZzke9Nz7feO19VkXvlg-Wut4m2VmkONYqkl1gLrehdAd1cP48QfvbPkio4uL2_3c-RAZRGng8Z9z8FBm03L3s7AnKWCFUbSSqqax5Kyxy6a9iGy85wVs26NyE5oqdgAyQ-SLdwpfbtu2h699M_-mGAqoVUfuDHXFYo2MwkV0KWNysYaStfx5ALCm08USIsAhfKrGRDqLFyYpDlNYHvJrvy4yKbI3j8qQ3xTAUFDsdcfiYsZfBNit9zNTzVZCo7uWx2Z_E4iTbHwh-UMWXPB42BWd3Ks6eWaivj5HHzXRXnqokuE8xNRHGLv8rZWIao8GQldq1lM3vgmAUYy6h6N5jbu5qVPspUV8LKa_SM7OD9ew2AyFeblezotp4vCakxGCczr5nti9Malb361pdMiNzwE-dPfk9AfqFG0-e2Tlk-NK3rIPpB2zfI9CSnJcPsDUC3nPSFA-d0LPnS2UFLDA_0-TeV_VIPnc9Ql4FFkwURIxRR2CQbeNCcuvL6xoHvD2036aBY56p6MvBdefwPx-229oIa0COwlcMMhMqM3yjbHadJZmPJMzpl25wd16a4At6cjBpf9a8Ca3S9W6do0K-1uPUeuoNmlS0zpMw4XRdWeGyWrWXeJGTO05suPbZeuaqBtuPHDkI-9xW0LzMLKoY_AHGhGAbs1fm-QW1KpT24QncK5PTqaknQ6k7RhLzzwQ7tJ1PNq804OyT4ydO-t7_4U8JDGfel-jsAMQXawoWJR1yN7NqqZ38Ro9-CYylw9Xaragv8KLwHJ8ZY6RxNEpNMeZ-FRr8B7Cdrv9-ldAl_KZyIloRii7rx8uh5JibMLwfSpDRvuGwpcP2n_3Nw09j79e4lCA7LOi6VPzcdKlGV2Dgku9arLBQ7ecH4-9BBWO7oYCJHsYhVbN-pE9ruYk-OtR6b8BS_S-JH3AXV4t7EpfLkxeHHa1-ManjqcXz9FN-pPdJTaEWufjn-KjJvjkxnRUirYy-8f13fgo-EfX7XqYtVCzM92j_D7Mm4Tlx1fgr25G2nq3sJd55wV15p6LgViX5pKQFAmUul5-AAzWP0aSHj3wE58nwZXl9kVt0FYlOEH4UN0Av-ZwkuFVDr9yBpSSzZpR-glrfKRyi2aceWmIHukoFLTDkUfR3zIatNAEAsgA-JhuDdtzNkrWwYfhfS5LO0GJq24pUoaEf4NZJVAGKNNCO7Q8rV2WWWIDo65etGApD4g56b5AbjKm1UPF5gdAQcNHdINuJRUexhSH2mzcoUEDLr9BFJQ3wXxus0qTWtU0or_qGQBLWGKQN6W2xYE4OUSvS4BRWnFCwe8MDSe305CfU-NQ3A_C6kre7JcCHyJzGrLZBiBf2JPPfZPWPN5vQ0V2pc60wDOhJnewtsvgfOouxsNpH9JHRYhrIBg6a42gkeuLRPE5CCfYelZKTfNbfeH02YBRJA1bBl6C854fIoYeWrSwf5aRSW8KnSvuh6_VnbWPja_p9t4h80rDXCwX2QDZnR-bezauJqHTgBO2eshoSlMtvUUejRJrfu3OXB3d1mQdxgQ6EvgKbbImmKxg7tOQ-FPb6o3Bq9hEAoHVNZLWT7V5YXstytf-7u4eE3ybYhCwCgM88d4YtxYJorXqScX3Chx-ZkwDn4vGQc_XBOpr0AO5JubQgsmd_VfoMLonvMTBacZnf8P9KzVdqK4625PKykYwfzEbclw6rYwOuM5qlKINNmW-iPRdX540mLSTVabvMF9fI73pxXmDCbvIG58UsAQZ9oBJzpfIeDqOZkpqEANjwV-Htbdsuy-pprQMRK6IHBI20kr6onDNZxgWw9ezIxSJAmehzSzHMckBsMgm7GCX3wJUddavepnX_eroA0zD5XjidhoyWk-BrNxUaESZhFwUUj_IGGPYNs41V23te7Eh2gjrsAka5ffPEwxd0L9Lzs_MyNdn7kqQTxl8tJ-U_kHC9RkTSCszn9PIt7DAy9YBkiXc0nO__zoCjHZKPBeFpv2jYPfO4JAcyJR0o22xl1hc1C7LuLlhenUFmHryg5qS41QpvoS9RK9rDDzNq_6AI6qlKzdIpdaJ5Z_Puk2_jBnTc_IPHCWkzXArHfj-Th3f6UoIvwPyBvLOThGFFPWb4fShmTFlLuslwvaRjI6RFWYbsNAdybrW7-2R550xSC_OJL2poNvHFCC-98Ms2rNMOBRDRW7B1DOBnmhplLj6d5Tqr6tPbermzAI1RCyLsiEThu2jGOgp3fSwdPB6FVKeiLIeNj42F8VQlyiazs0Ra6wSuLfENpT7cBSzeTzptxB0U49LaU_Q4ypDRA3FpTGYRTUktPfS8rsnvXWOGJxpTNHBgnfXhl0tBoNE4qN-Re0P1VzHHxdvSb7sUSGh3jwxkFJqFdOC9jwV9DL42RvRCNIw0Wk0suojKrAoFkTUU04gXH3WxGKmJ0Qo0DtoCnJ4yLGz6twiFnsThzqNPxVTSC2WIsX3xFouC14l8eRUfAVhtAeUejF4v1_sCBFsqISNUn_PtPOS4OR0_Ql0aZSBG2ZgQEz9WzNtwrXXY_JBZ66XGUuqVvFNLH1wMqcjSqPKe-blAfm1VnQIXb7OyZqwNYeldXihgPPD5F-Lt1GlvrDbGa9iipVUP6VCOxyFLsYoWEaYlS_9-Zt94-oeVAwFkFLJOwh7Frc3wo2G06v4SPgRl6AmTHh5rtmp4mR76pAUdrUBIAM3GYU7iwyUJkBDZUuMcUYS0Ci7Kbj8JVe-RNZuiuRqfiCOl2ty8xSF7tHgcL0n_YtkkCD9km6uRUKEyfbeZZh6Gv3erKQMpnKElpSgCg0yrW6OvYW_IOIgskaVP9xGDIxgSOMX8KuycPJozTrgIO5uzAeIqMhCVbUgX1ZdCcI2lgk8q4kVT2EWAQtlMcIWjsjEeR_5g9llLTj6stYP3QRb9ZWFj65aoNjb35U_OR4BHDjjzqq0hdBRLduGaevrB7U6EgC0m_qkdsFPFxzMqkFLpn2a_7JRHCfNmAhL1aVvql5Ed-GJIJjnJuPEZw1PNf3ouHLgVkzn-cECq8vsmSklCUolSYKLd-Xcj82aC6HIUf3WdYJwihOWqua3V6bPMfhwd4zZkXm4MvnTXRdlGjjrcpIRj2TBot-A7odNLSpUOaLGqMIjd6JQ-2JWs11kWgVao57RwB6BANhyMt_mke0VMibvvfxY3eRI3cWXpwBTjXrHGEk7n10AFoFwzoNGRADH7RUvtggyCdq01CR_Fr7w_yHvEvniwWtj3QyUV_EoST-gAPLNf4dVWKnAabbg5Alo4TqiqSqiQ7kyH-c1MzibTgVkW6CxdneU93iwu3oy9; Identity.ExternalC3=WyP8h5N0UilAsBVQ4cQtXIm3xHpiNckYo92gt89zgz-VAOhWKvnIWJhElDXhZsvhc-MyE-dPuuOojoCpWOQiZO-UTtwbB6IzkkJaKYzYacRwAaJ4lHKG6zkRfuinBSt_153s8Pb4s0BA2lhaB7gQW3HIdyqWJ3-m48HANpmp4939nXxAXxvRBTqGWkI5kmxWeT0gy4Gglqnk3NpH9yGyWvGkIJ_ueMXsQygW-SxcnLZGdqAywPjxqrGfWbID6go3Kr-98V2UGurxrJrieFUoEupmIgX8Lb9l8ZHDy5k8LI0SQuGpRrQl5Snj6UACWRwQR1x6bQm8xFMtl_HUbUzvImjJBhWKyTwNbGWdXr9hKhwga0f7H-zVVpTnc3vRBuIQWKbtL1c_WQy_aE5SOQsJaps6XCkzFxmAcTnciq6upFd4qrSqwaTyZaqfXGWM-ocBpfQQsU4Jd7ImwwuGyJwOYybWl9h2OKwnKSCCSCpbh_Gk917iDmk4ETxq7f-eCDOWHlFlc0FbkV_wKnNr0xbjXBMzyC8o8btDdvFpwqLfa9GjkxY5dSkumnBkJimbkO_V9j0_N5BgHW2fs1a1gZBfqOpOGLbc3SZOomFe8JEkSLYxQCSFsLBnjTdn9j4UM8xsJ6KCSNpEDIgPHPg78T1-NPz2Rqf6_fELye6RnYp4seLT6wcvd9cRxK-SgpVLxDsIwfThF6E9L1oz8BUHJ_ku8_X66DtuokBkVN2kM4xqqiVxVebhoSIkBGY7Bo4Vkw4ZxN4IkTIrRNvhDpmfX_6QK1JJxydo_wSuZGZUdoGkZ8SfgLDvqG8WKIPmHSqXiu0Ut3ZhtSjToMlTCq_51ksh8yzJ2b3Pp3S3KkO1gnIwDsBtUVBb94zJm66xU9DcmBxklURkjWcix7yNX74HXMgOZ4FwSxmKBoyOlUS0--DMR5o0BWfv4bJEVCcNJSZt7Kj3v6EifP8oC7c4Qm_S_IydTeR4NG7hnEeFnWNzkK90JweTfinlm8o-s9VibvqcRt8ZUhEoJYjGJJoS9HhARLjAFvVmE7FU-0MtdkZc7M8sAC5bDdESN4gsXipE9Dl2IOGCW7uXokRP; XSRF-TOKEN=CfDJ8ACGaVZFf85LhB9TbiDOuIZbzT_sXeiaO6R46OqpqEMccc7nIgBq0n1RStHCtf-8eNSG8333ug6zsmC4vtCIfqqRMGy5rS9aFyOkElYeyAzQy7SMzD74Vfrdy7nenNjAkEo_qkm2Ekfdq9uA0qOgvlJPD400luOdCJgNK4D4uMHVlUjxp_Zc7WJZrkdCG8g6gQ"
# GISMAP_VERIFY_TOKEN = "CfDJ8ACGaVZFf85LhB9TbiDOuIaJxUeBWY3x7tIo9tPpqABYU-f_6nkNnwMXNc_5-JPPlL7qSJJN1XHhfJfEriG1FrUwxDy62v16a1MIpQCLwR-dbaxi51y52pXj-GYCoG5lslRzeoWBVut3oFXftnDrgK1SZhwhgfI-995UgHuM-CClN5tHlcQOTOa-SuHN1e-wNw"

# DATABASE_API_BASE = "http://localhost:8000"


# ========================
# 🔐 RBAC CHECK
# ========================
def check_scope_permission(user, project_id=None, road_id=None, region_id=None, action="read"):
    filters = {"user": user}

    if project_id:
        filters["project_id"] = project_id
    if road_id:
        filters["road_id"] = road_id
    if region_id:
        filters["region_id"] = region_id

    scopes = frappe.get_all(
        "Tree Filter Scope",
        filters=filters,
        fields=["name", "permissions"]
    )

    if not scopes:
        frappe.throw("Permission denied")

    for scope in scopes:
        if action in scope.permissions:
            return True

    frappe.throw("Permission denied")


# ========================
# 🧾 LOGGING
# ========================
def log_proxy(endpoint, method, request_payload, response_payload, status_code):
    doc = frappe.get_doc({
        "doctype": "Tree Proxy Log",
        "endpoint": endpoint,
        "method": method,
        "request_payload": json.dumps(request_payload),
        "response_payload": json.dumps(response_payload),
        "status_code": status_code
    })
    doc.insert(ignore_permissions=True)


# ========================
# 🌐 SCHEMA METADATA
# ========================
@frappe.whitelist()
def get_schema_metadata(idDirectory):
    url = f"{EXTERNAL_API_BASE}/api/HTKT/PropertiesDirectory/get-directoryById-app?id={idDirectory}"

    res = requests.get(url)
    data = res.json()

    if "result" not in data:
        return {"success": False, "data": []}

    # log_proxy(url, "GET", {"idDirectory": idDirectory}, data, res.status_code)

    return {"success": True, "data": data["result"]}


# ========================
# 🌳 GET STREETLIGHTS
# ========================
@frappe.whitelist()
def get_streetlights(projectId='', roadId='', area_code='', idDirectory=[''], page=0, limit=0, search=''):
    # user = frappe.session.user

    # check_scope_permission(user, projectId, roadId, regionId, "read")

    # params = {
    #     "projectId": projectId,
    #     "roadId": roadId,
    #     "regionId": regionId,
    #     "idDirectory": idDirectory
    # }

    page = int(page)
    limit = int(limit)

    # External API defaults to a small page size when countnumber is 0.
    # For map screens we pass limit=0 to request all rows, so force a large batch.
    if limit <= 0:
        skipnumber = 0
        countnumber = 100000
    else:
        page = max(page, 1)
        skipnumber = (page - 1) * limit
        countnumber = limit
    
    payload = frappe.request.json

    KNOWN_DIRECTORY_IDS = [
        "48471ace-96ee-86dc-5215-3a2108371c36",
        "08bc9e9b-d755-f72e-10a9-3a213441939a",
    ]
    TARGET_PARENT_ID = "fb972cae-1a35-eeb8-1b1a-3a2108359a3e"

    id_directories = payload.get("idDirectories", [])

    if not id_directories:
        try:
            dirs_res = requests.get(f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-directory-app", timeout=10)
            dirs_data = dirs_res.json().get("result", [])
            id_directories = [d.get("id") for d in dirs_data if d.get("parentId") == TARGET_PARENT_ID]
        except Exception as e:
            frappe.log_error(f"Failed to fetch directories: {e}", "Proxy Error")

    if not id_directories:
        id_directories = KNOWN_DIRECTORY_IDS

    project_id = payload.get("projectId")
    area_code = payload.get("area_code")

    # Save original pagination values before potentially overriding for client-side filtering
    orig_skipnumber = skipnumber
    orig_countnumber = countnumber

    body = {
        "idDirectories": id_directories,
        # Do NOT send idProject/idArea to external API — it uses its own GIS IDs
        # which differ from Frappe/ERPNext project names. Post-enrichment filter
        # applied below instead.
        "skipnumber": 0 if (roadId or project_id or area_code) else skipnumber,
        "countnumber": 100000 if (roadId or project_id or area_code) else countnumber,
        "search": search
    }

    # url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-number-object-by-IdDirectory-app?id={idDirectory}&skipnumber={skipnumber}&countnumber={countnumber}&search={search}"
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/GetAllObjectByIdAPP"
    # res = requests.get(url, params=params)

    try:
        res = requests.post(url, json=body, timeout=30)
    except requests.exceptions.RequestException as e:
        frappe.log_error(f"get_streetlights request failed: {e}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": str(e) }

    if not res.ok:
        frappe.log_error(f"get_streetlights external API returned {res.status_code}: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": f"External API error: {res.status_code}" }

    try:
        data = res.json()
    except Exception as e:
        frappe.log_error(f"get_streetlights JSON parse error: {e}. Body: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": "Invalid JSON response from external API" }

    if data.get("code") == "ok":
        result = data.get("result", {})
        # Get roadId, regionId, projectId list from tree_mapping based on streetlightId in result
        streetlight_ids = [streetlight.get("id") for streetlight in result.get("lstResult", [])]
        streetlight_mappings = frappe.db.get_values(
            "Streetlight Mapping",
            filters={"tree_id": ("in", streetlight_ids)},
            fieldname=["tree_id", "road_id", "area_code", "project_id", "model3d_id", "model3d_url", "model3d_properties", "species_id", "image_2d_url"],
            as_dict=True
        )
        mapping_dict = {
            m["tree_id"]: m
            for m in streetlight_mappings
        }
        # Fetch ALL Streetlight Types — limit_page_length=0 bypasses Frappe's default 20-record cap
        all_species_records = frappe.db.get_all(
            "Streetlight Type",
            fields=["name", "type_name", "default_model_3d_url", "default_3d_properties", "default_2d"],
            limit_page_length=0,
        )
        # Keyed by Frappe name (ID) — used when species_id is stored in Streetlight Mapping
        species_dict = {s["name"]: s for s in all_species_records}
        # Keyed by type_name AND by name — covers both human-readable and ID values in GIS listProperties
        species_by_type_name = {s["type_name"]: s for s in all_species_records if s.get("type_name")}
        species_by_type_name.update({s["name"]: s for s in all_species_records})
        streetlights = result.get("lstResult", [])

        # Enrich route_name from Route doctype (batch lookup)
        road_ids_in_result = list({m.get("road_id") for m in streetlight_mappings if m.get("road_id")})
        routes = frappe.db.get_values(
            "Route",
            filters={"name": ("in", road_ids_in_result)} if road_ids_in_result else {"name": "__nonexistent__"},
            fieldname=["name", "route_name", "route_code"],
            as_dict=True
        ) if road_ids_in_result else []
        route_dict = {r["name"]: r for r in routes}

        # Field codes in GIS listProperties that carry the streetlight type name
        SPECIES_PROP_CODES = {"LOAICOT", "LOAICAY", "LOAIDEN", "LOAIDENDUONG", "SPECIESID",
                              "loaicot", "loaicay", "loaiden", "loaidenduong", "speciesid"}

        def _extract_gis_type_name(sl):
            """Return the type name/id from GIS properties, or None.
            Bulk API returns propertiesGeojson (flat dict), not listProperties."""
            # 1. listProperties array (detail API / some directories)
            props_sources = [
                sl.get("listProperties") or [],
                (sl.get("properties") or {}).get("listProperties") or [],
            ]
            for props in props_sources:
                for prop in props:
                    if prop.get("codeProperties", "").upper() in {c.upper() for c in SPECIES_PROP_CODES}:
                        val = prop.get("defalutValue") or prop.get("defaultValue") or ""
                        if val:
                            return val
            # 2. propertiesGeojson flat dict (bulk API GetAllObjectByIdAPP)
            geo = sl.get("propertiesGeojson") or {}
            for code in SPECIES_PROP_CODES:
                val = geo.get(code) or geo.get(code.upper()) or geo.get(code.lower())
                if val:
                    return val
            return None

        for streetlight in streetlights:
            mapping = mapping_dict.get(streetlight.get("id"))
            if mapping:
                species = species_dict.get(mapping.get("species_id")) or {}
                streetlight["projectId"] = mapping.get("project_id")
                streetlight["roadId"] = mapping.get("road_id")
                streetlight["area_code"] = mapping.get("area_code")
                streetlight["model3dId"] = mapping.get("model3d_id")
                streetlight["model3d_url"] = mapping.get("model3d_url")
                streetlight["model3d_properties"] = mapping.get("model3d_properties")
                # image_2d_url: per-light saved → species default → GIS property fallback
                image_2d = mapping.get("image_2d_url") or species.get("default_2d") or None
                if not image_2d:
                    gis_type = _extract_gis_type_name(streetlight)
                    if gis_type:
                        fallback_species = species_by_type_name.get(gis_type) or {}
                        image_2d = fallback_species.get("default_2d") or None
                        if fallback_species and not species:
                            species = fallback_species
                streetlight["image_2d_url"] = image_2d
                streetlight["species_default_2d"] = species or None
                streetlight["species_name"] = species.get("type_name")
                streetlight["species_default_model_3d_url"] = species.get("default_model_3d_url")
                streetlight["species_default_3d_properties"] = species.get("default_3d_properties")
                # Enrich route_name
                road_doc = route_dict.get(mapping.get("road_id"))
                streetlight["route_name"] = road_doc.get("route_name") if road_doc else None
            else:
                # No Frappe mapping — try to resolve species from GIS properties directly
                gis_type = _extract_gis_type_name(streetlight)
                species = (species_by_type_name.get(gis_type) if gis_type else None) or {}
                streetlight["projectId"] = None
                streetlight["roadId"] = None
                streetlight["area_code"] = None
                streetlight["model3dId"] = None
                streetlight["model3d_url"] = None
                streetlight["model3d_properties"] = None
                streetlight["image_2d_url"] = species.get("default_2d") or None
                streetlight["species_default_2d"] = species or None
                streetlight["species_name"] = species.get("type_name") or None
                streetlight["species_default_model_3d_url"] = species.get("default_model_3d_url") or None
                streetlight["species_default_3d_properties"] = species.get("default_3d_properties") or None
                streetlight["route_name"] = None

        # Apply roadId filter after enrichment (external API doesn’t support it)
        if roadId:
            streetlights = [s for s in streetlights if s.get("roadId") == roadId]
            # Re-paginate manually after filtering
            total_filtered = len(streetlights)
            streetlights = streetlights[orig_skipnumber: orig_skipnumber + orig_countnumber]
            return {
                "success": True,
                "data": streetlights,
                "total": total_filtered
            }

        # Apply projectId filter after enrichment (external API doesn’t support it reliably)
        if project_id:
            streetlights = [s for s in streetlights if s.get("projectId") == project_id]
            total_filtered = len(streetlights)
            streetlights = streetlights[orig_skipnumber: orig_skipnumber + orig_countnumber]
            return {
                "success": True,
                "data": streetlights,
                "total": total_filtered
            }

        # Apply area_code filter after enrichment
        area_code_filter = payload.get("area_code")
        if area_code_filter:
            streetlights = [s for s in streetlights if s.get("area_code") == area_code_filter]
            total_filtered = len(streetlights)
            streetlights = streetlights[orig_skipnumber: orig_skipnumber + orig_countnumber]
            return {
                "success": True,
                "data": streetlights,
                "total": total_filtered
            }

        return {
            "success": True,
            "data": streetlights,
            "total": result.get("total", 0)
        }

    # log_proxy(url, "GET", params, data, res.status_code)

    return {"success": False, "data": [], "total": 0}

# ========================
# 🔄 GET STREETLIGHT DETAIL
# ========================
@frappe.whitelist()
def get_streetlight(id):
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-object?id={id}"

    res = requests.get(url) #, cookies={"cookie": GISMAP_COOKIE})
    data = res.json()

    if data.get("code") == "ok":
        mapping = frappe.db.get_value(
            "Streetlight Mapping", {"tree_id": id},
            ["model3d_url", "model3d_properties", "species_id"],
            as_dict=True
        ) or {}

        model3d_props = mapping.get("model3d_properties") or {}
        if isinstance(model3d_props, str):
            try:
                model3d_props = json.loads(model3d_props)
            except Exception:
                model3d_props = {}

        custom_model_url = mapping.get("model3d_url") or ""
        species_id = mapping.get("species_id") or ""

        object3D = {
            "model_3d_file": custom_model_url,
            "modelUrl": custom_model_url,
            "is_default": not bool(custom_model_url),
            "bearing": model3d_props.get("bearing", 0.0),
            "scale": model3d_props.get("scale", 1.0),
            "elevation": model3d_props.get("elevation", 0.0),
            "source": "dthub",
            "app_name": STREETLIGHT_APP_NAME,
        }

        data = data.get("result", {})

        # Enrich with Streetlight Type defaults
        if species_id:
            species = frappe.db.get_value(
                "Streetlight Type", species_id,
                ["type_name", "default_model_3d_url", "default_3d_properties", "default_2d"],
                as_dict=True
            ) or {}
            data["species_name"] = species.get("type_name") or ""
            data["species_default_model_3d_url"] = species.get("default_model_3d_url") or ""
            data["species_default_3d_properties"] = species.get("default_3d_properties") or ""
            data["species_default_2d"] = species.get("default_2d") or ""

            # If no custom model, fall back to type's default model
            if not custom_model_url and species.get("default_model_3d_url"):
                type_props = species.get("default_3d_properties") or {}
                if isinstance(type_props, str):
                    try:
                        type_props = json.loads(type_props)
                    except Exception:
                        type_props = {}
                object3D["model_3d_file"] = species.get("default_model_3d_url")
                object3D["modelUrl"] = species.get("default_model_3d_url")
                object3D["bearing"] = type_props.get("bearing", 0.0)
                object3D["scale"] = type_props.get("scale", 1.0)
                object3D["elevation"] = type_props.get("elevation", 0.0)
                object3D["is_default"] = True

        data["object3D"] = object3D
        return {
            "success": True,
            "data": data,
        }

    return {"success": False, "data": {}}

# ========================
# 📤 UPLOAD 3D MODEL TO S3
# ========================
@frappe.whitelist()
def upload_3d_model_s3():
    file = frappe.request.files.get("file")
    app_name = frappe.form_dict.get("app_name", STREETLIGHT_APP_NAME)

    if not file:
        frappe.throw("No file provided")

    url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.upload_model_to_s3"
    headers = {
        "Authorization": f"token {SERVER_B_API_KEY}:{SERVER_B_API_SECRET}",
        "Accept": "application/json"
    }

    res = requests.post(
        url,
        headers=headers,
        files={"file": (file.filename, file.stream, file.content_type)},
        data={"app_name": app_name}
    )

    if res.status_code != 200:
        frappe.log_error(res.text, "Server B upload_model_to_s3 Error")
        frappe.throw("Failed to upload file to Server B")

    result = res.json().get("message", {})
    file_url = result.get("file_url")

    if not file_url:
        frappe.throw("Server B did not return a file_url")

    return {"success": True, "file_url": file_url}


# ========================
# 🌱 CREATE STREETLIGHT
# ========================
@frappe.whitelist()
def create_streetlight():
    # user = frappe.session.user
    payload = frappe.request.json

    projectId = payload.get("projectId")
    roadId = payload.get("roadId")
    area_code = payload.get("area_code")
    streetlightId = payload.get("id")
    name1 = payload.get("nameObject") if payload.get("nameObject") else ""
    object3D = payload.get("object3D")
    geometry = payload.get("geometry")
    species_id = payload.get("species_id")
    image_2d_url = payload.get("image_2d_url") or None
    management_units_id = payload.get("management_units_id")
    execution_units_id = payload.get("execution_units_id")

    model3d_properties = { "scale": object3D.get("scale", 1.0), "bearing": object3D.get("bearing", 0.0), "elevation": object3D.get("elevation", 0.0) } if object3D else {}

    # Resolve image_2d_url: custom from form > species default_2d
    if not image_2d_url and species_id:
        image_2d_url = frappe.db.get_value("Streetlight Type", species_id, "default_2d") or None

    # ✅ validation
    # if not (projectId or roadId or regionId):
    #     frappe.throw("At least one of projectId, roadId, or regionId is required")

    # check_scope_permission(user, projectId, roadId, regionId, "write")

    payload.pop("projectId", None)
    payload.pop("roadId", None)
    payload.pop("regionId", None)
    payload.pop("species_id", None)
    payload.pop("image_2d_url", None)
    payload.pop("management_units_id", None)
    payload.pop("execution_units_id", None)
    # Set object3D to None
    payload["object3D"] = None

    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/create-object"
    res = requests.post(url, json=payload)

    data = res.json()

    if res.status_code != 200:
        frappe.throw("External API failed")

    actual_streetlight_id = data.get("result", {}).get("id")

    # ========================
    # 💾 SAVE TO tree_mapping
    # ========================
    try:
        insert_fields = {
            "doctype": "Streetlight Mapping",
            "tree_id": actual_streetlight_id,
            "road_id": roadId,
            "project_id": projectId,
            "area_code": area_code,
            "name1": name1,
            "species_id": species_id,
            "management_units_id": management_units_id,
            "execution_units_id": execution_units_id,
        }
        if image_2d_url:
            insert_fields["image_2d_url"] = image_2d_url
        if model3d_properties:
            insert_fields.update({
                "model3d_properties": model3d_properties
            })
        doc = frappe.get_doc(insert_fields)

        doc.insert(ignore_permissions=True)
        frappe.db.commit()

    except Exception:
        frappe.log_error(frappe.get_traceback(), "Streetlight Mapping Insert Error")

    # # ========================
    # # 🏢 CREATE 3D MODEL ON SERVER B
    # # ========================
    if object3D:
        try:
            model_location_str = json.dumps(geometry) if geometry else None
            model_3d_file = object3D.get("model_3d_file")
            model_payload = {
                "app_name": STREETLIGHT_APP_NAME,
                "model_name": name1 or actual_streetlight_id,
                "model_location": model_location_str,
                "source": object3D.get("source", "dthub"),
                "scale": object3D.get("scale", 1.0),
                "bearing": object3D.get("bearing", 0.0),
                "elevation": object3D.get("elevation", 0.0),
                "model_3d_file": model_3d_file,
                "is_default": object3D.get("is_default", False),
            }
            b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
            b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
            b_data = b_res.json().get("message", {})

            model_id = b_data.get("model_id")
            if model_id:
                update_fields = {"model3d_id": model_id}
                # Lưu URL file S3 nếu người dùng đã upload file .glb riêng
                if model_3d_file:
                    update_fields["model3d_url"] = model_3d_file
                frappe.db.set_value(
                    "Streetlight Mapping",
                    {"tree_id": actual_streetlight_id},
                    update_fields
                )
                frappe.db.commit()

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Server B create_model Error")

    # # log_proxy(url, "POST", payload, data, res.status_code)

    return {"success": True, "data": actual_streetlight_id}

# ========================
# 🔄 BULK CREATE STREETLIGHTS
# ========================
@frappe.whitelist()
def bulk_create_streetlights():
    original_payload = frappe.request.json
    api_payload = []

    # ========================
    # 🧹 PREPARE API PAYLOAD
    # ========================
    original_payload = original_payload.get("streetlights") or original_payload.get("trees", [])
    if isinstance(original_payload, str):
        original_payload = json.loads(original_payload)
    for item in original_payload:
        api_item = item.copy()

        api_item.pop("projectId", None)
        api_item.pop("roadId", None)
        api_item.pop("area_code", None)
        api_item["object3D"] = None

        api_payload.append(api_item)

    # ========================
    # 🌐 CALL EXTERNAL API
    # ========================
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/create-list-object"
    res = requests.post(url, json=api_payload)

    if res.status_code != 200:
        frappe.throw("External API failed")

    data = res.json()

    result = data.get("result", {})
    list_objects = result.get("listobject", [])

    # ========================
    # 🌿 PRE-FETCH SPECIES 3D DATA
    # ========================
    species_ids = list({item.get("species_id") for item in original_payload if item.get("species_id")})
    species_list = frappe.db.get_values(
        "Green Tree Species",
        filters={"name": ("in", species_ids)},
        fieldname=["name", "default_model_3d_url", "default_3d_properties"],
        as_dict=True
    ) if species_ids else []
    species_dict = {s["name"]: s for s in species_list}

    # ========================
    # 💾 SAVE TO DB
    # ========================
    coord_mapping = {
        (obj["geometry"]["coordinates"][0], obj["geometry"]["coordinates"][1]): obj
        for obj in list_objects
    }
    for item in original_payload:
        try:
            coords = item.get("geometry", {}).get("coordinates", [])
            key = tuple(coords) if coords else None

            api_obj = coord_mapping.get(key, {})
            actual_streetlight_id = api_obj.get("id") or item.get("id")
            species_id = item.get("species_id")
            species = species_dict.get(species_id, {})

            # Lấy thông tin 3D từ Green Tree Species
            default_3d_props = species.get("default_3d_properties") or {}
            if isinstance(default_3d_props, str):
                try:
                    default_3d_props = json.loads(default_3d_props)
                except Exception:
                    default_3d_props = {}

            model3d_properties = {
                "scale": default_3d_props.get("scale", 1.0),
                "bearing": default_3d_props.get("bearing", 0.0),
                "elevation": default_3d_props.get("elevation", 0.0),
            }
            model3d_url = species.get("default_model_3d_url") or ""

            doc = frappe.get_doc({
                "doctype": "Streetlight Mapping",
                "tree_id": actual_streetlight_id,
                "road_id": item.get("roadId"),
                "project_id": item.get("projectId"),
                "area_code": item.get("area_code"),
                "name1": item.get("nameObject") or "",
                "species_id": species_id,
                "management_units_id": item.get("management_units_id"),
                "execution_units_id": item.get("execution_units_id"),
                "model3d_url": model3d_url,
                "model3d_properties": model3d_properties,
            })
            doc.insert(ignore_permissions=True)

            # ========================
            # 🏢 CREATE 3D MODEL ON SERVER B
            # ========================
            if model3d_url:
                try:
                    geometry = item.get("geometry")
                    model_location_str = json.dumps(geometry) if geometry else None
                    name1 = item.get("nameObject") or actual_streetlight_id
                    model_payload = {
                        "app_name": STREETLIGHT_APP_NAME,
                        "model_name": name1,
                        "model_location": model_location_str,
                        "source": "dthub",
                        "scale": model3d_properties.get("scale", 1.0),
                        "bearing": model3d_properties.get("bearing", 0.0),
                        "elevation": model3d_properties.get("elevation", 0.0),
                        "model_3d_file": model3d_url,
                        "is_default": False if model3d_url else True,
                    }
                    b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
                    b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
                    b_data = b_res.json().get("message", {})

                    model_id = b_data.get("model_id")
                    if model_id:
                        frappe.db.set_value(
                            "Streetlight Mapping",
                            {"tree_id": actual_streetlight_id},
                            {"model3d_id": model_id}
                        )
                except Exception:
                    frappe.log_error(frappe.get_traceback(), "Server B create_model Error (bulk)")

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Streetlight Mapping Insert Error")

    frappe.db.commit()

    return {"success": True, "data": data}


# ========================
# 🔄 UPDATE STREETLIGHT
# ========================
@frappe.whitelist()
def update_streetlight():
    # user = frappe.session.user
    payload = frappe.request.json

    projectId = payload.get("projectId")
    roadId = payload.get("roadId")
    area_code = payload.get("area_code")
    streetlightId = payload.get("id")
    name1 = payload.get("nameObject") if payload.get("nameObject") else ""
    object3D = payload.get("object3D")
    geometry = payload.get("geometry")
    species_id = payload.get("species_id")
    image_2d_url = payload.get("image_2d_url") or None
    management_units_id = payload.get("management_units_id")
    execution_units_id = payload.get("execution_units_id")

    model3d_properties = { "scale": object3D.get("scale", 1.0), "bearing": object3D.get("bearing", 0.0), "elevation": object3D.get("elevation", 0.0) } if object3D else {}

    # Resolve image_2d_url: custom from form > species default_2d
    if not image_2d_url and species_id:
        image_2d_url = frappe.db.get_value("Streetlight Type", species_id, "default_2d") or None

    # check_scope_permission(user, projectId, roadId, regionId, "write")

    payload.pop("projectId", None)
    payload.pop("roadId", None)
    payload.pop("area_code", None)
    payload.pop("object3D", None)
    payload.pop("species_id", None)
    payload.pop("image_2d_url", None)
    payload.pop("management_units_id", None)
    payload.pop("execution_units_id", None)

    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/update-object"
    res = requests.post(url, json=payload)
    data = res.json()

    if res.status_code != 200:
        frappe.throw("External API failed")

    try:
        existing_name = frappe.db.exists(
            "Streetlight Mapping",
            {"tree_id": streetlightId}
        )

        if existing_name:
            # 👉 Update
            doc = frappe.get_doc("Streetlight Mapping", existing_name)
            doc.road_id = roadId
            doc.project_id = projectId
            doc.area_code = area_code
            doc.name1 = name1
            doc.species_id = species_id
            doc.management_units_id = management_units_id
            doc.execution_units_id = execution_units_id
            if image_2d_url:
                doc.image_2d_url = image_2d_url
            if model3d_properties:
                doc.model3d_properties = model3d_properties
            # Save model3d_url from object3D (updated when user changes light type)
            if object3D and object3D.get("modelUrl"):
                doc.model3d_url = object3D.get("modelUrl")
            elif object3D and object3D.get("model_3d_file"):
                doc.model3d_url = object3D.get("model_3d_file")

            doc.save(ignore_permissions=True)

        else:
            # 👉 Insert mới
            doc = frappe.get_doc({
                "doctype": "Streetlight Mapping",
                "tree_id": streetlightId,
                "road_id": roadId,
                "project_id": projectId,
                "area_code": area_code,
                "name1": name1,
                "species_id": species_id,
                "management_units_id": management_units_id,
                "execution_units_id": execution_units_id,
            })
            if image_2d_url:
                doc.image_2d_url = image_2d_url
            if model3d_properties:
                doc.model3d_properties = model3d_properties

            doc.insert(ignore_permissions=True)

        frappe.db.commit()

    except Exception:
        frappe.log_error(frappe.get_traceback(), "Streetlight Mapping Upsert Error")

    # ========================
    # 🏢 UPDATE 3D MODEL ON SERVER B
    # ========================
    if object3D:
        try:
            # Get existing model3d_id from Tree Mapping
            existing_model_id = frappe.db.get_value(
                "Streetlight Mapping",
                {"tree_id": streetlightId},
                "model3d_id"
            )

            model_location_str = json.dumps(geometry) if geometry else None
            model_3d_file = object3D.get("model_3d_file")

            if existing_model_id:
                # Update existing model
                update_payload = {
                    "model_id": existing_model_id,
                    "model_name": name1 or streetlightId,
                    "model_location": model_location_str,
                    "scale": object3D.get("scale", 1.0),
                    "bearing": object3D.get("bearing", 0.0),
                    "elevation": object3D.get("elevation", 0.0),
                    "model_3d_file": model_3d_file,
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.update_model"
                b_res = requests.post(b_url, json=update_payload, headers=get_server_b_headers())
                b_data = b_res.json().get("message", {})

                # Cập nhật model3d_url nếu file đã thay đổi
                if model_3d_file:
                    frappe.db.set_value(
                        "Streetlight Mapping",
                        {"tree_id": streetlightId},
                        "model3d_url",
                        model_3d_file
                    )
                    frappe.db.commit()

            else:
                # No existing model → create new one
                model_payload = {
                    "app_name": STREETLIGHT_APP_NAME,
                    "model_name": name1 or streetlightId,
                    "model_location": model_location_str,
                    "source": object3D.get("source", "dthub"),
                    "scale": object3D.get("scale", 1.0),
                    "bearing": object3D.get("bearing", 0.0),
                    "elevation": object3D.get("elevation", 0.0),
                    "model_3d_file": model_3d_file,
                    "is_default": object3D.get("is_default", False),
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
                b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
                b_data = b_res.json().get("message", {})

                model_id = b_data.get("model_id")
                if model_id:
                    update_fields = {"model3d_id": model_id}
                    # Lưu URL file S3 nếu người dùng đã upload file .glb riêng
                    if model_3d_file:
                        update_fields["model3d_url"] = model_3d_file
                    frappe.db.set_value(
                        "Streetlight Mapping",
                        {"tree_id": streetlightId},
                        update_fields
                    )
                    frappe.db.commit()

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Server B update_model Error")

    # log_proxy(url, "PUT", payload, data, res.status_code)

    return {"success": True, "data": data}


# ========================
# ❌ DELETE STREETLIGHT
# ========================
@frappe.whitelist()
def delete_streetlight(streetlight_id, delete_3d=False):
    # user = frappe.session.user

    # check_scope_permission(user, projectId, roadId, regionId, "write")

    # ========================
    # 🏢 DELETE 3D MODEL ON SERVER B FIRST
    # ========================
    delete_3d = str(delete_3d).lower() == "true"
    try:
        doc = frappe.get_doc("Streetlight Mapping", {"tree_id": streetlight_id})

        if doc.model3d_id:
            b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.delete_model"
            b_res = requests.post(
                b_url,
                json={"model_id": doc.model3d_id},
                headers=get_server_b_headers()
            )
            if b_res.status_code != 200:
                frappe.log_error(b_res.text, "Server B delete_model Error")
            
            doc.model3d_id = None
            doc.save(ignore_permissions=True)
            frappe.db.commit()
        

    except Exception:
        frappe.log_error(frappe.get_traceback(), "Server B delete_model Lookup Error")

    # ========================
    # 🗺️ DELETE FROM GISMAP
    # ========================
    if not delete_3d:
        url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/delete-object?id={streetlight_id}"
        res = requests.delete(url) #, headers={"Cookie": GISMAP_COOKIE, "RequestVerificationToken": GISMAP_VERIFY_TOKEN})

        if res.status_code != 200:
            frappe.throw("External API failed")

        try:
            data = res.json() if res.text.strip() else {}
        except Exception:
            data = {}

        # ========================
        # 🗑️ DELETE FROM tree_mapping
        # ========================
        try:
            existing_name = frappe.db.exists(
                "Streetlight Mapping",
                {"tree_id": streetlight_id}
            )

            if existing_name:
                doc = frappe.get_doc("Streetlight Mapping", existing_name)
                doc.delete(ignore_permissions=True)
                frappe.db.commit()

            return {"success": True}

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Streetlight Mapping Delete Error")
            return {"success": False}

    # log_proxy(url, "DELETE", payload, data, res.status_code)




# ========================
# 📤 EXPORT DATA
# ========================
@frappe.whitelist()
def export_data(format="json", filters=None):
    user = frappe.session.user

    filters = json.loads(filters or "{}")

    projectId = filters.get("projectId")
    roadId = filters.get("roadId")
    regionId = filters.get("regionId")

    check_scope_permission(user, projectId, roadId, regionId, "read")

    url = f"{EXTERNAL_API_BASE}/trees/export"
    res = requests.get(url, params=filters)

    data = res.json()

    log_proxy(url, "GET", filters, data, res.status_code)

    # format transform
    if format == "json":
        return data

    elif format == "txt":
        return {"data": json.dumps(data)}

    elif format == "xml":
        xml = "<data>"
        for item in data:
            xml += "<item>"
            for k, v in item.items():
                xml += f"<{k}>{v}</{k}>"
            xml += "</item>"
        xml += "</data>"
        return {"data": xml}

    else:
        frappe.throw("Unsupported format")

# ========================
# GET DIRETORIES
# ========================
@frappe.whitelist()
def get_directories():
    target_parent_id = "fb972cae-1a35-eeb8-1b1a-3a2108359a3e"
    url = f"{EXTERNAL_API_BASE}/api/khaithac/khaiThacDirectory/get-list-layer-has-setting"

    try:
        res = requests.get(url, timeout=30)
    except requests.exceptions.RequestException as e:
        frappe.log_error(f"get_directories request failed: {e}", "Proxy Error")
        return { "success": False, "data": [], "error": str(e) }

    if not res.ok:
        frappe.log_error(f"get_directories external API returned {res.status_code}: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "error": f"External API error: {res.status_code}" }

    try:
        data = res.json()
    except Exception as e:
        frappe.log_error(f"get_directories JSON parse error: {e}. Body: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "error": "Invalid JSON response from external API" }

    if "result" not in data:
        return { "success": False, "data": [] }
        
    # List comprehension to filter the items
    filtered_items = [
        item for item in data["result"] 
        if item.get("parentId") == target_parent_id
    ]
    
    return { "success": True, "data": filtered_items }

# ========================
# 🔄 SYNC ALL 3D MODELS
# ========================
@frappe.whitelist()
def sync_all_3d_models():
    filters = [
        ["model3d_id", "=", None],
        ["model3d_id", "=", ""]
    ]
    streetlights = frappe.db.get_all(
        "Streetlight Mapping",
        fields=["tree_id", "model3d_id", "model3d_url", "name1"],
        filters=filters
    )
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-geometry-by-list-id"
    ids = [streetlight.get("tree_id") for streetlight in streetlights]
    res = requests.post(url, json={"ids": ids})
    data = res.json()
    trees_geometry_map = {
        item.get("id"): item.get("geometry")
        for item in data.get("result", [])
    }
    synced_count = 0

    for streetlight in streetlights:
        streetlight_id = streetlight.get("tree_id")
        model3d_id = streetlight.get("model3d_id")

        name_object = streetlight.get("name1") or streetlight_id
        geometry = trees_geometry_map.get(streetlight_id)
        model3d_url = streetlight.get("model3d_url")

        # Tọa độ không gian
        model_location_str = json.dumps(geometry) if geometry else None

        # Payload đẩy lên server B (các góc xoay, scale mặc định)
        model_payload = {
            "app_name": STREETLIGHT_APP_NAME,
            "model_name": name_object,
            "model_location": model_location_str,
            "source": "dthub",
            "scale": 1.0,
            "bearing": 0.0,
            "elevation": 0.0,
            "model_3d_file": model3d_url,
            "is_default": False,
        }

        try:
            b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
            b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
            b_data = b_res.json().get("message", {})

            new_model_id = b_data.get("model_id")

            if new_model_id:
                # Cập nhật hoặc tạo mới vào bảng Streetlight Mapping
                existing_name = frappe.db.exists("Streetlight Mapping", {"tree_id": streetlight_id})
                if existing_name:
                    doc = frappe.get_doc("Streetlight Mapping", existing_name)
                    doc.model3d_id = new_model_id
                    if model3d_url:
                        doc.model3d_url = model3d_url
                    doc.save(ignore_permissions=True)
                else:
                    doc = frappe.get_doc({
                        "doctype": "Streetlight Mapping",
                        "tree_id": streetlight_id,
                        "model3d_id": new_model_id,
                        "model3d_url": model3d_url,
                        "name1": name_object
                    })
                    doc.insert(ignore_permissions=True)

                frappe.db.commit()
                synced_count += 1

        except Exception as e:
            frappe.log_error(frappe.get_traceback(), f"Sync 3D Model Error for Streetlight {streetlight_id}")

    return {"success": True, "synced_count": synced_count}


# ========================
# 🔄 BULK SET STREETLIGHT TYPE
# ========================
def _do_bulk_set_streetlight_type(type_name, species_id):
    """Background worker: cập nhật LOAICOT + species_id cho tất cả đèn"""
    KNOWN_DIRECTORY_IDS = [
        "48471ace-96ee-86dc-5215-3a2108371c36",  # Đèn chiếu sáng
        "08bc9e9b-d755-f72e-10a9-3a213441939a",  # test
    ]
    try:
        dirs_res = requests.get(
            f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-directory-app",
            timeout=10
        )
        dirs_data = dirs_res.json().get("result", [])
        target_parent_id = "fb972cae-1a35-eeb8-1b1a-3a2108359a3e"
        id_directories = [d.get("id") for d in dirs_data if d.get("parentId") == target_parent_id]
        if not id_directories:
            id_directories = KNOWN_DIRECTORY_IDS
    except Exception:
        id_directories = KNOWN_DIRECTORY_IDS

    try:
        batch_res = requests.post(
            f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/GetAllObjectByIdAPP",
            json={"idDirectories": id_directories, "skipnumber": 0, "countnumber": 100000, "search": ""},
            timeout=60
        )
        batch_data = batch_res.json()
    except Exception as e:
        frappe.log_error(str(e), "bulk_set_streetlight_type: GetAll")
        return

    if batch_data.get("code") != "ok":
        frappe.log_error("External API code != ok", "bulk_set_streetlight_type: GetAll")
        return

    lst_result = batch_data.get("result", {}).get("lstResult", [])
    streetlight_ids = [s["id"] for s in lst_result if s.get("id")]

    ext_updated = 0
    ext_failed = 0

    for sl in lst_result:
        sl_id = sl.get("id")
        if not sl_id:
            continue
        try:
            detail_res = requests.get(
                f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-object?id={sl_id}",
                timeout=10
            )
            detail = detail_res.json().get("result", {})

            list_props = detail.get("listProperties", [])
            loaicot_found = False
            for prop in list_props:
                if prop.get("codeProperties") in ("LOAICOT", "loaicot"):
                    prop["defalutValue"] = type_name
                    loaicot_found = True
                    break
            if not loaicot_found:
                list_props.append({
                    "codeProperties": "LOAICOT",
                    "nameProperties": "Loại cột",
                    "typeProperties": "string",
                    "isShow": True,
                    "isView": False,
                    "defalutValue": type_name,
                    "orderProperties": 23,
                    "typeSystem": 3
                })
            detail["listProperties"] = list_props

            update_res = requests.post(
                f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/update-object",
                json=detail,
                timeout=10
            )
            if update_res.status_code == 200:
                ext_updated += 1
            else:
                ext_failed += 1
                frappe.log_error(f"{sl_id}: HTTP {update_res.status_code}", "bulk_set_streetlight_type: update ext")
        except Exception as e:
            ext_failed += 1
            frappe.log_error(f"{sl_id}: {str(e)}", "bulk_set_streetlight_type: update ext")

    frappe_updated = 0
    frappe_created = 0

    if streetlight_ids:
        existing_mappings = frappe.db.get_all(
            "Streetlight Mapping",
            filters={"tree_id": ("in", streetlight_ids)},
            fields=["name", "tree_id"]
        )
        existing_set = {m["tree_id"] for m in existing_mappings}

        if existing_mappings:
            ids_sql = ", ".join([f"'{tid}'" for tid in existing_set])
            frappe.db.sql(
                f'UPDATE "tabStreetlight Mapping" SET species_id = %s WHERE tree_id IN ({ids_sql})',
                (species_id,)
            )
            frappe_updated = len(existing_mappings)

        new_ids = [sid for sid in streetlight_ids if sid not in existing_set]
        for sl_id in new_ids:
            try:
                doc = frappe.get_doc({
                    "doctype": "Streetlight Mapping",
                    "tree_id": sl_id,
                    "species_id": species_id,
                })
                doc.insert(ignore_permissions=True)
                frappe_created += 1
            except Exception as e:
                frappe.log_error(f"{sl_id}: {str(e)}", "bulk_set_streetlight_type: insert mapping")

        frappe.db.commit()

    frappe.log_error(
        f"type_name={type_name} species_id={species_id} total={len(streetlight_ids)} "
        f"ext_updated={ext_updated} ext_failed={ext_failed} "
        f"frappe_updated={frappe_updated} frappe_created={frappe_created}",
        "bulk_set_streetlight_type: DONE"
    )


@frappe.whitelist()
def bulk_set_streetlight_type(type_name="Đèn đơn"):
    """Enqueue bulk update LOAICOT + species_id cho tất cả đèn đường (chạy background)"""
    species_docs = frappe.get_all(
        "Streetlight Type",
        filters={"type_name": type_name},
        fields=["name", "type_name"],
        limit=1
    )
    if not species_docs:
        species_docs = frappe.get_all(
            "Streetlight Type",
            filters=[["type_name", "like", f"%{type_name}%"]],
            fields=["name", "type_name"],
            limit=1
        )
    if not species_docs:
        return {"success": False, "error": f"Không tìm thấy loại đèn '{type_name}'"}

    species_id = species_docs[0]["name"]

    frappe.enqueue(
        "appgeo.streetlight_management.api.proxy._do_bulk_set_streetlight_type",
        queue="long",
        timeout=3600,
        type_name=type_name,
        species_id=species_id,
    )

    return {
        "success": True,
        "message": f"Đang cập nhật '{type_name}' cho tất cả đèn trong background. Kiểm tra Error Log (title: 'bulk_set_streetlight_type: DONE') khi hoàn thành.",
        "species_id": species_id,
    }


# Backward-compatible aliases for existing callers.
@frappe.whitelist()
def get_trees(projectId='', roadId='', area_code='', idDirectory=[''], page=0, limit=0, search=''):
    return get_streetlights(projectId, roadId, area_code, idDirectory, page, limit, search)


@frappe.whitelist()
def get_tree(id):
    return get_streetlight(id)


@frappe.whitelist()
def create_tree():
    return create_streetlight()


@frappe.whitelist()
def bulk_create_trees():
    return bulk_create_streetlights()


@frappe.whitelist()
def update_tree():
    return update_streetlight()


@frappe.whitelist()
def delete_tree(tree_id, delete_3d=False):
    return delete_streetlight(tree_id, delete_3d)


# ========================
# 🗺️ BULK SYNC TILESET
# ========================
def _do_bulk_sync_streetlight_tileset():
    """Background worker: tạo/cập nhật Model3D App cho tất cả đèn đường → pipeline sinh tileset.json"""
    KNOWN_DIRECTORY_IDS = [
        "48471ace-96ee-86dc-5215-3a2108371c36",
        "08bc9e9b-d755-f72e-10a9-3a213441939a",
    ]
    try:
        dirs_res = requests.get(
            f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-directory-app", timeout=10
        )
        dirs_data = dirs_res.json().get("result", [])
        target_parent_id = "fb972cae-1a35-eeb8-1b1a-3a2108359a3e"
        id_directories = [d.get("id") for d in dirs_data if d.get("parentId") == target_parent_id]
        if not id_directories:
            id_directories = KNOWN_DIRECTORY_IDS
    except Exception:
        id_directories = KNOWN_DIRECTORY_IDS

    try:
        batch_res = requests.post(
            f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/GetAllObjectByIdAPP",
            json={"idDirectories": id_directories, "skipnumber": 0, "countnumber": 100000, "search": ""},
            timeout=60,
        )
        batch_data = batch_res.json()
    except Exception as e:
        frappe.log_error(str(e), "bulk_sync_streetlight_tileset: GetAll")
        return

    if batch_data.get("code") != "ok":
        frappe.log_error("External API code != ok", "bulk_sync_streetlight_tileset: GetAll")
        return

    lst_result = batch_data.get("result", {}).get("lstResult", [])
    streetlight_ids = [s["id"] for s in lst_result if s.get("id")]

    # Batch load mappings + species
    mappings = frappe.db.get_all(
        "Streetlight Mapping",
        filters={"tree_id": ("in", streetlight_ids)},
        fields=["name", "tree_id", "model3d_id", "model3d_url", "model3d_properties", "species_id"],
    )
    mapping_dict = {m["tree_id"]: m for m in mappings}

    species_ids = list({m["species_id"] for m in mappings if m.get("species_id")})
    if species_ids:
        species_records = frappe.db.get_all(
            "Streetlight Type",
            filters={"name": ("in", species_ids)},
            fields=["name", "default_model_3d_url", "default_3d_properties"],
        )
    else:
        species_records = []
    species_dict = {s["name"]: s for s in species_records}

    created = updated = failed = skipped = 0

    for sl in lst_result:
        sl_id = sl.get("id")
        if not sl_id:
            continue

        geometry = sl.get("geometry")
        if not geometry:
            skipped += 1
            continue

        name = sl.get("nameObject", sl_id)
        mapping = mapping_dict.get(sl_id, {})
        model3d_id = mapping.get("model3d_id")
        model3d_url = mapping.get("model3d_url") or ""

        # Resolve 3D properties: custom > species default
        model3d_props = mapping.get("model3d_properties") or {}
        if isinstance(model3d_props, str):
            try:
                model3d_props = json.loads(model3d_props)
            except Exception:
                model3d_props = {}

        species = species_dict.get(mapping.get("species_id"), {})
        if not model3d_props and species.get("default_3d_properties"):
            raw = species["default_3d_properties"]
            if isinstance(raw, str):
                try:
                    raw = json.loads(raw)
                except Exception:
                    raw = {}
            model3d_props = raw

        scale = float(model3d_props.get("scale", 1.0))
        bearing = float(model3d_props.get("bearing", 0.0))
        elevation = float(model3d_props.get("elevation", 0.0))

        # model_3d_file: custom upload > species default
        model_3d_file = model3d_url or species.get("default_model_3d_url") or ""
        if not model_3d_file:
            skipped += 1
            continue

        model_location_str = json.dumps(geometry)

        try:
            if model3d_id:
                update_payload = {
                    "model_id": model3d_id,
                    "model_name": name,
                    "model_location": model_location_str,
                    "scale": scale,
                    "bearing": bearing,
                    "elevation": elevation,
                    "model_3d_file": model_3d_file,
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.update_model"
                b_res = requests.post(b_url, json=update_payload, headers=get_server_b_headers(), timeout=30)
                if b_res.ok:
                    updated += 1
                else:
                    failed += 1
                    frappe.log_error(f"{sl_id} update HTTP {b_res.status_code}", "bulk_sync_streetlight_tileset")
            else:
                create_payload = {
                    "app_name": STREETLIGHT_APP_NAME,
                    "model_name": name,
                    "model_location": model_location_str,
                    "source": "dthub",
                    "scale": scale,
                    "bearing": bearing,
                    "elevation": elevation,
                    "model_3d_file": model_3d_file,
                    "is_default": False,
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
                b_res = requests.post(b_url, json=create_payload, headers=get_server_b_headers(), timeout=30)
                b_data = b_res.json().get("message", {})
                new_model_id = b_data.get("model_id")
                if new_model_id:
                    frappe.db.set_value(
                        "Streetlight Mapping",
                        {"tree_id": sl_id},
                        "model3d_id",
                        new_model_id,
                    )
                    created += 1
                else:
                    failed += 1
                    frappe.log_error(f"{sl_id} create no model_id: {b_res.text[:200]}", "bulk_sync_streetlight_tileset")
        except Exception as e:
            failed += 1
            frappe.log_error(f"{sl_id}: {str(e)}", "bulk_sync_streetlight_tileset: item")

    frappe.db.commit()
    frappe.log_error(
        f"total={len(lst_result)} created={created} updated={updated} failed={failed} skipped={skipped}",
        "bulk_sync_streetlight_tileset: DONE",
    )


@frappe.whitelist()
def bulk_sync_streetlight_tileset():
    """Enqueue đồng bộ tất cả đèn đường với pipeline tileset 3D (tạo/cập nhật Model3D App)"""
    frappe.enqueue(
        "appgeo.streetlight_management.api.proxy._do_bulk_sync_streetlight_tileset",
        queue="long",
        timeout=7200,
    )
    return {
        "success": True,
        "message": "Đang đồng bộ tileset cho tất cả đèn đường trong background. Kiểm tra Error Log (title: 'bulk_sync_streetlight_tileset: DONE') khi hoàn thành.",
    }