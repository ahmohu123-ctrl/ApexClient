package com.apex.optimize;

/** Every line the mod prints carries the same prefix so a log grep is the proof. */
public final class Log {
   public static void line(String s) {
      System.out.println("[APEXOPT] " + s);
      System.out.flush();
   }
}
